export type UserRole = 'researcher' | 'organization';

export type ProgramStatus = 'active' | 'paused' | 'closed';

export type VulnerabilityCategory =
  | 'Smart Contracts'
  | 'DeFi / Protocol'
  | 'Web & API'
  | 'Infrastructure'
  | 'Cryptography'
  | 'Mobile';

export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';

export type SeverityLevel = 'low' | 'medium' | 'high' | 'critical';

export type SubmissionStatus =
  'pending' | 'under_review' | 'accepted' | 'rejected' | 'paid' | 'disputed';

export type MilestoneStage =
  'escrow_locked' | 'report_committed' | 'triage_verified' | 'payout_released';

export interface NotificationPreferences {
  newBounties: boolean;
  submissionUpdates: boolean;
  payoutAlerts: boolean;
  securityAdvisories: boolean;
}

export interface SecuritySettings {
  requireWalletSignature: boolean;
  twoFactorEnabled: boolean;
  pgpFingerprint: string;
}

export interface UserAccount {
  id: string;
  role: UserRole;
  handle: string;
  email: string;
  organizationName?: string;
  walletAddress?: string;
  bio: string;
  specialties: string[];
  verified: boolean;
  joinedAt: string;
  notifications: NotificationPreferences;
  security: SecuritySettings;
}

export interface SeverityRewardTier {
  severity: SeverityLevel;
  minEth: string;
  maxEth: string;
}

export interface BountyProgram {
  _id: string;
  onChainProgramId?: number;
  organizationAddress: string;
  organizationName: string;
  title: string;
  summary: string;
  targetAsset: string;
  categories: VulnerabilityCategory[];
  difficulty: DifficultyLevel;
  scopeAssets: string[];
  outOfScope: string[];
  severityLevels: SeverityRewardTier[];
  minRewardEth: string;
  maxRewardEth: string;
  escrowBalanceEth: string;
  deadline: string;
  submissionRequirements: string;
  rulesAndEligibility: string;
  submissionsCount: number;
  scopeHash: string;
  txHash?: string;
  status: ProgramStatus;
  featured?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VulnerabilitySubmission {
  id: string;
  bountyId: string;
  onChainBountyId?: number;
  onChainSubmissionId?: number;
  bountyTitle: string;
  organizationName: string;
  researcherHandle: string;
  researcherAddress: string;
  category: string;
  title: string;
  affectedAsset: string;
  severity: SeverityLevel;
  description: string;
  reproductionSteps: string;
  impact: string;
  remediation?: string;
  attachmentsCount?: number;
  reportHash: string;
  metadataHash?: string;
  ipfsCid?: string;
  encryptedEnvelope?: {
    version: 'bountychain-e2ee-v1';
    cipher: 'AES-256-GCM';
    keyWrapAlgorithm: 'RSA-OAEP-SHA256';
    iv: string;
    aad: string;
    ciphertextWithTag: string;
    wrappedKeys: {
      organization: string;
      researcher: string;
    };
    recipientFingerprints: {
      organization: string;
      researcher: string;
    };
  };
  retentionPolicy?: {
    retentionDays: number;
    expiresAt: string;
    lifecycleState: 'active_encrypted' | 'archived_encrypted' | 'purged';
  };
  status: SubmissionStatus;
  milestoneStage: MilestoneStage;
  milestones?: Array<{
    index: number;
    title: string;
    percentage: number;
    amountEth: string;
    released: boolean;
    txHash?: string;
  }>;
  agreedRewardEth?: string;
  rewardPaidEth?: string;
  payoutTxHash?: string;
  reviewNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DisputeItem {
  id: string;
  onChainDisputeId?: number;
  submissionId: string;
  onChainSubmissionId?: number;
  bountyTitle: string;
  initiatorAddress: string;
  reason: string;
  evidenceHash: string;
  status:
    | 'open'
    | 'under_arbitration'
    | 'resolved_for_researcher'
    | 'resolved_for_organization'
    | 'dismissed';
  txHash?: string;
  resolutionNotes?: string;
  createdAt: string;
}

export interface AchievementBadge {
  id: string;
  name: string;
  description: string;
  tier: 'bronze' | 'silver' | 'gold' | 'mythic';
  unlocked: boolean;
  unlockedAt?: string;
}

export interface LeaderboardEntry {
  rank: number;
  rankTier?: string;
  handle: string;
  walletAddress: string;
  reputationPoints: number;
  acceptedReports: number;
  rejectedReports?: number;
  completedMilestones?: number;
  criticalFindings: number;
  totalRewardsEth: string;
  badges: string[];
}

export interface TransactionRecord {
  id: string;
  type: 'escrow_deposit' | 'report_commitment' | 'bounty_payout' | 'escrow_refund';
  amountEth: string;
  counterparty: string;
  txHash: string;
  chainId: number;
  status: 'confirmed' | 'pending';
  timestamp: string;
}

export interface HealthStatus {
  service: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  database: {
    readyState: number;
    status: string;
  };
  storage: {
    ipfsConfigured: boolean;
    encryptionModel?: string;
    encryptionConfigured?: boolean;
    vaultConfigured?: boolean;
  };
  blockchain: {
    chainId: number;
    escrowContractConfigured: boolean;
    reputationContractConfigured: boolean;
  };
}
