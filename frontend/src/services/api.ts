import { frontendEnv } from '../config/env';
import type { BountyProgram, HealthStatus, SeverityLevel, UserRole } from '../types';
import type { HybridEncryptedEnvelope } from './reportCrypto';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.name = 'ApiClientError';
  }
}

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: {
    message: string;
    details?: unknown;
  };
}

const TOKEN_STORAGE_KEY = 'bountychain_tokens_v1';

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

export function getStoredTokens(): StoredTokens | null {
  try {
    const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredTokens) : null;
  } catch {
    return null;
  }
}

export function setStoredTokens(tokens: StoredTokens | null): void {
  try {
    if (tokens) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage issues
  }
}

let inFlightRefresh: Promise<StoredTokens | null> | null = null;

async function refreshTokensSingleFlight(
  baseUrl: string,
  refreshToken: string,
): Promise<StoredTokens | null> {
  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      try {
        const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (refreshRes.ok) {
          const refreshed = (await refreshRes.json()) as ApiEnvelope<StoredTokens>;
          if (refreshed.success && refreshed.data) {
            setStoredTokens(refreshed.data);
            return refreshed.data;
          }
        }
      } catch {
        // Refresh request failed
      }
      setStoredTokens(null);
      window.dispatchEvent(new CustomEvent('bountychain:auth-invalidated'));
      return null;
    })().finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}

async function rawRequest<T>(path: string, init?: RequestInit, retryAuth = true): Promise<T> {
  const baseUrl = frontendEnv.apiBaseUrl.replace(/\/$/, '');
  const tokens = getStoredTokens();

  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(tokens?.accessToken ? { Authorization: `Bearer ${tokens.accessToken}` } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 401 && retryAuth && tokens?.refreshToken && !path.startsWith('/auth/')) {
    const refreshed = await refreshTokensSingleFlight(baseUrl, tokens.refreshToken);
    if (refreshed) {
      return rawRequest<T>(path, init, false);
    }
  }

  let payload: ApiEnvelope<T>;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    throw new ApiClientError(response.status, `Unexpected non-JSON response (${response.status})`);
  }

  if (!response.ok || !payload.success || payload.data === undefined) {
    throw new ApiClientError(
      response.status,
      payload.error?.message ?? `Request failed with status ${response.status}`,
      payload.error?.details,
    );
  }

  return payload.data;
}

export interface AuthUserPayload {
  id: string;
  email?: string;
  handle: string;
  role: UserRole;
  walletAddress?: string;
}

export interface AuthSessionResponse {
  user: AuthUserPayload;
  accessToken: string;
  refreshToken: string;
}

export interface CreateBountyApiInput {
  onChainBountyId?: number;
  organizationAddress: string;
  organizationName: string;
  title: string;
  summary: string;
  targetAsset: string;
  categories: string[];
  difficulty: string;
  scopeAssets: string[];
  outOfScope: string[];
  minRewardEth: string;
  maxRewardEth: string;
  escrowBalanceEth: string;
  deadline: string;
  submissionRequirements: string;
  rulesAndEligibility: string;
  txHash?: string;
}

export interface CreateSubmissionApiInput {
  bountyId: string;
  researcherAddress: string;
  category: string;
  severity: SeverityLevel;
  reportHash: string;
  attachmentsCount: number;
  retentionDays?: number;
  encryptedEnvelope: HybridEncryptedEnvelope;
  pinToIpfs?: boolean;
  onChainSubmissionId?: number;
}

export interface BackendSubmissionRecord {
  _id?: string;
  id?: string;
  bountyId: string;
  onChainBountyId?: number;
  onChainSubmissionId?: number;
  researcherAddress: string;
  researcherHandle?: string;
  category?: string;
  claimedSeverity?: SeverityLevel;
  severity?: SeverityLevel;
  reportHash: string;
  encryptedEnvelopeHash?: string;
  ipfsCid?: string;
  attachmentsCount?: number;
  retentionPolicy?: {
    retentionDays: number;
    expiresAt: string;
    lifecycleState: 'active_encrypted' | 'archived_encrypted' | 'purged';
  };
  status: 'pending' | 'under_review' | 'accepted' | 'rejected' | 'paid' | 'disputed';
  agreedRewardWei?: string;
  paidRewardWei?: string;
  payoutTxHash?: string;
  createdAt: string;
  updatedAt?: string;
}

export const api = {
  getHealth: () => rawRequest<HealthStatus>('/health'),

  // Auth & SIWE Wallet
  register: (body: {
    email: string;
    password: string;
    handle: string;
    role: 'researcher' | 'organization';
    walletAddress?: string;
    organizationName?: string;
    bio?: string;
    specialties?: string[];
  }) =>
    rawRequest<AuthSessionResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    rawRequest<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  requestWalletChallenge: (body: {
    walletAddress: string;
    role?: 'researcher' | 'organization';
    chainId: number;
    domain: string;
  }) =>
    rawRequest<{ walletAddress: string; nonce: string; message: string }>(
      '/auth/wallet/challenge',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),
  verifyWalletSignature: (body: {
    walletAddress: string;
    signature: string;
    message: string;
    handle?: string;
    role?: 'researcher' | 'organization';
  }) =>
    rawRequest<AuthSessionResponse>('/auth/wallet/verify', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  logout: (refreshToken?: string) =>
    rawRequest<{ loggedOut: boolean }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }),
  getCurrentProfile: () => rawRequest<AuthUserPayload>('/auth/me'),
  updateProfile: (body: { handle?: string; bio?: string; specialties?: string[] }) =>
    rawRequest<AuthUserPayload>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  // Bounties
  getBounties: (status?: string) =>
    rawRequest<BountyProgram[]>(
      status ? `/bounties?status=${encodeURIComponent(status)}` : '/bounties',
    ),
  getBountyById: (id: string) => rawRequest<BountyProgram>(`/bounties/${encodeURIComponent(id)}`),
  createBounty: (payload: CreateBountyApiInput) =>
    rawRequest<BountyProgram>('/bounties', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Encryption Key Exchange
  registerPublicKey: (body: {
    publicKeyPem: string;
    walletSignature?: string;
    walletAddress?: string;
  }) =>
    rawRequest<{ fingerprint: string; publicKeyPem: string; authenticatedBinding: boolean }>(
      '/keys/register',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),
  getRecipientPublicKey: (bountyId: string) =>
    rawRequest<{
      bountyId: string;
      organizationAddress: string;
      publicKeyPem: string;
      fingerprint: string;
      bindingSignature?: string;
    }>(`/keys/bounty/${encodeURIComponent(bountyId)}`),

  // Submissions (E2EE)
  getMySubmissions: () => rawRequest<BackendSubmissionRecord[]>('/submissions/my'),
  getOrganizationSubmissions: () =>
    rawRequest<BackendSubmissionRecord[]>('/submissions/organization'),
  createSubmission: (payload: CreateSubmissionApiInput) =>
    rawRequest<BackendSubmissionRecord>('/submissions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getEncryptedSubmission: (id: string) =>
    rawRequest<{
      id: string;
      recipientRole: 'organization' | 'researcher';
      reportHash: string;
      encryptedEnvelope: HybridEncryptedEnvelope;
      retentionPolicy?: {
        retentionDays: number;
        expiresAt: string;
        lifecycleState: 'active_encrypted' | 'archived_encrypted' | 'purged';
      };
    }>(`/submissions/${encodeURIComponent(id)}/encrypted`),
  getSubmissionAccessLogs: (id: string) =>
    rawRequest<
      Array<{
        _id: string;
        action: string;
        actorUserId?: string;
        actorRole?: string;
        ipAddress?: string;
        createdAt: string;
      }>
    >(`/submissions/${encodeURIComponent(id)}/access-logs`),
  updateSubmissionRetention: (
    id: string,
    body: {
      retentionDays?: number;
      lifecycleState?: 'active_encrypted' | 'archived_encrypted' | 'purged';
    },
  ) =>
    rawRequest<BackendSubmissionRecord>(`/submissions/${encodeURIComponent(id)}/retention`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  reviewSubmission: (
    id: string,
    payload: {
      status: 'under_review' | 'accepted' | 'rejected';
      confirmedSeverity?: SeverityLevel;
      agreedRewardWei?: string;
      reviewNotes?: string;
      milestones?: Array<{ title: string; percentage: number }>;
    },
  ) =>
    rawRequest<BackendSubmissionRecord>(`/submissions/${encodeURIComponent(id)}/review`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateMilestone: (
    submissionId: string,
    index: number,
    payload: { released: boolean; txHash?: string },
  ) =>
    rawRequest<BackendSubmissionRecord>(
      `/submissions/${encodeURIComponent(submissionId)}/milestones/${index}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  // Rewards, Disputes & Verification
  verifyTransaction: (txHash: string) =>
    rawRequest<{ txHash: string; status: string; eventName: string }>('/rewards/verify-tx', {
      method: 'POST',
      body: JSON.stringify({ txHash }),
    }),
  getEscrowInfo: (bountyId: string) =>
    rawRequest<{ indexedEscrowEth: string; onChain: Record<string, string> | null }>(
      `/rewards/escrow/${encodeURIComponent(bountyId)}`,
    ),
  getDisputes: () =>
    rawRequest<
      Array<{
        _id: string;
        onChainDisputeId?: number;
        submissionId: string;
        bountyId: string;
        initiatorAddress?: string;
        reason: string;
        evidenceHash: string;
        status:
          | 'open'
          | 'under_arbitration'
          | 'resolved_for_researcher'
          | 'resolved_for_organization'
          | 'dismissed';
        resolutionNotes?: string;
        txHash?: string;
        createdAt: string;
      }>
    >('/disputes'),
  raiseDispute: (body: { submissionId: string; reason: string; onChainDisputeId?: number }) =>
    rawRequest<{ _id: string; status: string; evidenceHash: string }>('/disputes', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  resolveDispute: (
    disputeId: string,
    body: {
      decision: 'resolved_for_researcher' | 'resolved_for_organization' | 'dismissed';
      resolutionNotes: string;
      awardedWei?: string;
      txHash?: string;
    },
  ) =>
    rawRequest<{ _id: string; status: string }>(
      `/disputes/${encodeURIComponent(disputeId)}/resolve`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
    ),
  getRankings: () =>
    rawRequest<
      Array<{
        rank: number;
        rankTier: string;
        handle: string;
        walletAddress?: string;
        points: number;
        acceptedReports: number;
        rejectedReports: number;
        completedMilestones: number;
        criticalCount: number;
        totalRewardsEth: string;
        achievements: Array<{ id: string; name: string }>;
      }>
    >('/reputation/rankings'),
  getResearcherReputation: (identifier: string) =>
    rawRequest<{
      rank: number;
      rankTier: string;
      points: number;
      acceptedReports: number;
      rejectedReports: number;
      completedMilestones: number;
      totalRewardsEth: string;
      achievements: Array<{ id: string; name: string; description: string; unlockedAt: string }>;
    }>(`/reputation/${encodeURIComponent(identifier)}`),
};
