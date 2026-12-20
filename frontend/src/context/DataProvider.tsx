import { formatEther } from 'ethers';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { frontendEnv } from '../config/env';
import {
  DEV_BADGES,
  DEV_LEADERBOARD,
  DEV_SAMPLE_BOUNTIES,
  DEV_SAMPLE_SUBMISSIONS,
  DEV_TRANSACTIONS,
} from '../data/devSampleData';
import { useWallet } from '../hooks/useWallet';
import { api, BackendSubmissionRecord, getStoredTokens } from '../services/api';
import { sha256Hex } from '../utils/hash';
import type {
  BountyProgram,
  DisputeItem,
  MilestoneStage,
  SubmissionStatus,
  TransactionRecord,
  VulnerabilitySubmission,
} from '../types';
import { useAuth } from './authContext';
import {
  CreateBountyInput,
  DataContext,
  DataSourceMode,
  ReviewSubmissionInput,
  SubmitReportInput,
} from './dataContext';

function hydrateBackendBounty(raw: Partial<BountyProgram> & { _id: string }): BountyProgram {
  return {
    _id: raw._id,
    onChainProgramId: raw.onChainProgramId,
    organizationAddress: raw.organizationAddress ?? '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
    organizationName: raw.organizationName ?? 'Security Partner',
    title: raw.title ?? 'Untitled Bounty Program',
    summary: raw.summary ?? '',
    targetAsset: raw.targetAsset ?? raw.scopeAssets?.[0] ?? 'https://app.example.sec',
    categories: raw.categories?.length ? raw.categories : ['Smart Contracts'],
    difficulty: raw.difficulty ?? 'Intermediate',
    scopeAssets: raw.scopeAssets ?? [],
    outOfScope: raw.outOfScope ?? [],
    severityLevels: raw.severityLevels ?? [
      { severity: 'low', minEth: '0.1', maxEth: '0.5' },
      { severity: 'medium', minEth: '0.5', maxEth: '2.0' },
      { severity: 'high', minEth: '2.0', maxEth: '8.0' },
      { severity: 'critical', minEth: '8.0', maxEth: raw.maxRewardEth ?? '20.0' },
    ],
    minRewardEth: raw.minRewardEth ?? '0.1',
    maxRewardEth: raw.maxRewardEth ?? '10.0',
    escrowBalanceEth: raw.escrowBalanceEth ?? '0',
    deadline: raw.deadline ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    submissionRequirements:
      raw.submissionRequirements ?? 'Provide reproducible steps and clear impact assessment.',
    rulesAndEligibility: raw.rulesAndEligibility ?? 'Test only authorized assets listed in scope.',
    submissionsCount: raw.submissionsCount ?? 0,
    scopeHash: raw.scopeHash ?? '0x',
    txHash: raw.txHash,
    status: raw.status ?? 'active',
    createdAt: raw.createdAt ?? new Date().toISOString(),
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
  };
}

function mapBackendSubmission(
  raw: BackendSubmissionRecord,
  bounties: BountyProgram[],
): VulnerabilitySubmission {
  const bounty = bounties.find((b) => b._id === raw.bountyId);
  const milestoneMap: Record<SubmissionStatus, MilestoneStage> = {
    pending: 'report_committed',
    under_review: 'triage_verified',
    accepted: 'triage_verified',
    rejected: 'report_committed',
    disputed: 'triage_verified',
    paid: 'payout_released',
  };

  return {
    id: raw.id ?? raw._id ?? `sub-${Date.now()}`,
    bountyId: raw.bountyId,
    onChainBountyId: raw.onChainBountyId ?? bounty?.onChainProgramId,
    onChainSubmissionId: raw.onChainSubmissionId,
    bountyTitle: bounty?.title ?? 'Bounty Program',
    organizationName: bounty?.organizationName ?? 'Organization',
    researcherHandle: raw.researcherHandle ?? `${raw.researcherAddress.slice(0, 8)}...`,
    researcherAddress: raw.researcherAddress,
    category: raw.category ?? 'Smart Contracts',
    title: `Encrypted Envelope (${raw.reportHash.slice(0, 10)}...)`,
    affectedAsset: bounty?.scopeAssets[0] ?? 'Sealed (decrypt to view)',
    severity: raw.claimedSeverity ?? raw.severity ?? 'medium',
    description: 'End-to-end encrypted off-chain payload. Click Inspect to decrypt client-side.',
    reproductionSteps: 'Client-side decryption required with authorized private key.',
    impact: 'Client-side decryption required.',
    attachmentsCount: raw.attachmentsCount ?? 0,
    reportHash: raw.reportHash,
    ipfsCid: raw.ipfsCid,
    retentionPolicy: raw.retentionPolicy,
    status: raw.status,
    milestoneStage: milestoneMap[raw.status],
    agreedRewardEth: raw.agreedRewardWei ? formatEther(raw.agreedRewardWei) : undefined,
    rewardPaidEth: raw.paidRewardWei ? formatEther(raw.paidRewardWei) : undefined,
    payoutTxHash: raw.payoutTxHash,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt ?? raw.createdAt,
  };
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const { chainId } = useWallet();
  const activeChainId = chainId ?? frontendEnv.targetChainId;

  const [bounties, setBounties] = useState<BountyProgram[]>([]);
  const [submissions, setSubmissions] = useState<VulnerabilitySubmission[]>([]);
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<import('../types').LeaderboardEntry[]>(
    import.meta.env.DEV ? DEV_LEADERBOARD : [],
  );
  const [transactions, setTransactions] = useState<TransactionRecord[]>(
    import.meta.env.DEV ? DEV_TRANSACTIONS : [],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dataSourceMode, setDataSourceMode] = useState<DataSourceMode>('live');

  const refreshData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [remoteBounties, remoteRankings] = await Promise.all([
        api.getBounties(),
        api.getRankings().catch(() => []),
      ]);
      const hydrated = remoteBounties.map(hydrateBackendBounty);
      setBounties(hydrated);

      setLeaderboard(
        remoteRankings.map((r) => ({
          rank: r.rank,
          rankTier: r.rankTier,
          handle: r.handle,
          walletAddress: r.walletAddress ?? '',
          reputationPoints: r.points,
          acceptedReports: r.acceptedReports,
          rejectedReports: r.rejectedReports,
          completedMilestones: r.completedMilestones,
          criticalFindings: r.criticalCount,
          totalRewardsEth: r.totalRewardsEth,
          badges: r.achievements.map((a) => a.name),
        })),
      );

      if (getStoredTokens()?.accessToken && isAuthenticated) {
        const subPromise =
          user?.role === 'organization' ? api.getOrganizationSubmissions() : api.getMySubmissions();
        const [roleSubs, remoteDisputes] = await Promise.all([
          subPromise.catch(() => [] as BackendSubmissionRecord[]),
          api.getDisputes().catch(() => []),
        ]);
        setSubmissions(roleSubs.map((s) => mapBackendSubmission(s, hydrated)));
        setDisputes(
          remoteDisputes.map((d) => ({
            id: d._id,
            onChainDisputeId: d.onChainDisputeId,
            submissionId: d.submissionId,
            bountyTitle: hydrated.find((b) => b._id === d.bountyId)?.title ?? 'Bounty Program',
            initiatorAddress: d.initiatorAddress ?? '',
            reason: d.reason,
            evidenceHash: d.evidenceHash,
            status: d.status,
            resolutionNotes: d.resolutionNotes,
            txHash: d.txHash,
            createdAt: d.createdAt,
          })),
        );
      } else {
        setSubmissions([]);
        setDisputes([]);
      }
      setDataSourceMode('live');
    } catch (err) {
      if (import.meta.env.DEV) {
        setBounties((prev) => (prev.length > 0 ? prev : DEV_SAMPLE_BOUNTIES));
        setSubmissions((prev) => (prev.length > 0 ? prev : DEV_SAMPLE_SUBMISSIONS));
        setLeaderboard((prev) => (prev.length > 0 ? prev : DEV_LEADERBOARD));
        setDataSourceMode('development-fallback');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to fetch BountyChain records');
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const createBounty = useCallback(
    async (input: CreateBountyInput): Promise<BountyProgram> => {
      const now = new Date().toISOString();
      const scopeHash = await sha256Hex(
        JSON.stringify({ scopeAssets: input.scopeAssets, outOfScope: input.outOfScope }),
      );

      if (input.txHash) {
        setTransactions((prev) => [
          {
            id: `tx-${Date.now()}`,
            type: 'escrow_deposit',
            amountEth: input.escrowBalanceEth,
            counterparty: input.organizationName,
            txHash: input.txHash!,
            chainId: activeChainId,
            status: 'confirmed',
            timestamp: now,
          },
          ...prev,
        ]);
      }

      try {
        const created = await api.createBounty({
          onChainBountyId: input.onChainBountyId,
          organizationAddress: input.organizationAddress,
          organizationName: input.organizationName,
          title: input.title,
          summary: input.summary,
          targetAsset: input.targetAsset,
          categories: input.categories,
          difficulty: input.difficulty,
          scopeAssets: input.scopeAssets,
          outOfScope: input.outOfScope,
          minRewardEth: input.minRewardEth,
          maxRewardEth: input.maxRewardEth,
          escrowBalanceEth: input.escrowBalanceEth,
          deadline: input.deadline,
          submissionRequirements: input.submissionRequirements,
          rulesAndEligibility: input.rulesAndEligibility,
          txHash: input.txHash,
        });
        const fullProgram: BountyProgram = {
          ...hydrateBackendBounty(created),
          ...input,
          onChainProgramId: input.onChainBountyId ?? created.onChainProgramId,
          scopeHash: created.scopeHash || scopeHash,
        };
        setBounties((prev) => [fullProgram, ...prev]);
        return fullProgram;
      } catch (err) {
        if (!import.meta.env.DEV) {
          throw err;
        }
        const devProgram: BountyProgram = {
          _id: `dev-bounty-${Date.now()}`,
          onChainProgramId: input.onChainBountyId ?? bounties.length + 1,
          organizationAddress: input.organizationAddress,
          organizationName: input.organizationName,
          title: input.title,
          summary: input.summary,
          targetAsset: input.targetAsset,
          categories: input.categories,
          difficulty: input.difficulty,
          scopeAssets: input.scopeAssets,
          outOfScope: input.outOfScope,
          severityLevels: input.severityLevels,
          minRewardEth: input.minRewardEth,
          maxRewardEth: input.maxRewardEth,
          escrowBalanceEth: input.escrowBalanceEth,
          deadline: input.deadline,
          submissionRequirements: input.submissionRequirements,
          rulesAndEligibility: input.rulesAndEligibility,
          submissionsCount: 0,
          scopeHash,
          txHash: input.txHash,
          status: 'active',
          createdAt: now,
          updatedAt: now,
        };
        setBounties((prev) => [devProgram, ...prev]);
        setDataSourceMode('development-fallback');
        return devProgram;
      }
    },
    [activeChainId, bounties.length],
  );

  const updateBountyEscrowLocal = useCallback(
    (bountyId: string, newBalanceEth: string, status?: 'active' | 'cancelled') => {
      setBounties((prev) =>
        prev.map((item) =>
          item._id === bountyId
            ? {
                ...item,
                escrowBalanceEth: newBalanceEth,
                status: status === 'cancelled' ? 'closed' : (status ?? item.status),
              }
            : item,
        ),
      );
    },
    [],
  );

  const submitReport = useCallback(
    async (input: SubmitReportInput): Promise<VulnerabilitySubmission> => {
      const now = new Date().toISOString();
      const retentionDays = input.retentionDays ?? 365;
      const expiresAt = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000).toISOString();

      try {
        const created = await api.createSubmission({
          bountyId: input.bounty._id,
          researcherAddress: input.researcherAddress,
          category: input.category,
          severity: input.severity,
          reportHash: input.reportHash,
          attachmentsCount: input.attachmentsCount,
          retentionDays,
          encryptedEnvelope: input.encryptedEnvelope,
          pinToIpfs: input.pinToIpfs,
          onChainSubmissionId: input.onChainSubmissionId,
        });
        const mapped = mapBackendSubmission(created, [input.bounty]);
        const fullSubmission: VulnerabilitySubmission = {
          ...mapped,
          onChainBountyId: input.bounty.onChainProgramId,
          onChainSubmissionId: input.onChainSubmissionId ?? mapped.onChainSubmissionId,
          researcherHandle: input.researcherHandle,
          encryptedEnvelope: input.encryptedEnvelope,
          ...(input.localDecryptedPreview ?? {}),
        };
        setSubmissions((prev) => [fullSubmission, ...prev]);
        return fullSubmission;
      } catch (err) {
        if (!import.meta.env.DEV) {
          throw err;
        }
        const devSubmission: VulnerabilitySubmission = {
          id: `sub-${Date.now()}`,
          bountyId: input.bounty._id,
          onChainBountyId: input.bounty.onChainProgramId,
          onChainSubmissionId: input.onChainSubmissionId,
          bountyTitle: input.bounty.title,
          organizationName: input.bounty.organizationName,
          researcherHandle: input.researcherHandle,
          researcherAddress: input.researcherAddress,
          category: input.category,
          title: `Encrypted Envelope (${input.reportHash.slice(0, 10)}...)`,
          affectedAsset: input.localDecryptedPreview?.affectedAsset ?? 'Sealed Asset',
          severity: input.severity,
          description:
            input.localDecryptedPreview?.description ??
            'Sealed E2EE envelope stored locally in dev.',
          reproductionSteps: input.localDecryptedPreview?.reproductionSteps ?? '',
          impact: input.localDecryptedPreview?.impact ?? '',
          remediation: input.localDecryptedPreview?.remediation,
          attachmentsCount: input.attachmentsCount,
          reportHash: input.reportHash,
          encryptedEnvelope: input.encryptedEnvelope,
          retentionPolicy: {
            retentionDays,
            expiresAt,
            lifecycleState: 'active_encrypted',
          },
          status: 'pending',
          milestoneStage: 'report_committed',
          createdAt: now,
          updatedAt: now,
        };
        setSubmissions((prev) => [devSubmission, ...prev]);
        setBounties((prev) =>
          prev.map((item) =>
            item._id === input.bounty._id
              ? { ...item, submissionsCount: item.submissionsCount + 1 }
              : item,
          ),
        );
        setDataSourceMode('development-fallback');
        return devSubmission;
      }
    },
    [],
  );

  const reviewSubmission = useCallback(
    (input: ReviewSubmissionInput) => {
      const now = new Date().toISOString();
      setSubmissions((prev) =>
        prev.map((item) => {
          if (item.id !== input.submissionId) return item;
          if (input.status === 'paid' && input.payoutTxHash && input.rewardPaidEth) {
            setTransactions((txs) => [
              {
                id: `tx-${Date.now()}`,
                type: 'bounty_payout',
                amountEth: input.rewardPaidEth!,
                counterparty: item.researcherHandle,
                txHash: input.payoutTxHash!,
                chainId: activeChainId,
                status: 'confirmed',
                timestamp: now,
              },
              ...txs,
            ]);
          }
          return {
            ...item,
            status: input.status,
            milestoneStage: input.milestoneStage,
            agreedRewardEth: input.agreedRewardEth ?? item.agreedRewardEth,
            rewardPaidEth: input.rewardPaidEth ?? item.rewardPaidEth,
            reviewNotes: input.reviewNotes ?? item.reviewNotes,
            payoutTxHash: input.payoutTxHash ?? item.payoutTxHash,
            milestones: input.milestones ?? item.milestones,
            updatedAt: now,
          };
        }),
      );
    },
    [activeChainId],
  );

  const releaseSubmissionMilestone = useCallback(
    (params: { submissionId: string; milestoneIndex: number; txHash?: string }) => {
      const now = new Date().toISOString();
      setSubmissions((prev) =>
        prev.map((item) => {
          if (item.id !== params.submissionId || !item.milestones) return item;
          const updatedMilestones = item.milestones.map((m) =>
            m.index === params.milestoneIndex
              ? { ...m, released: true, txHash: params.txHash ?? m.txHash }
              : m,
          );
          const releasedEth = updatedMilestones
            .filter((m) => m.released)
            .reduce((sum, m) => sum + (Number.parseFloat(m.amountEth) || 0), 0);
          const allReleased = updatedMilestones.every((m) => m.released);
          const currentMilestone = updatedMilestones[params.milestoneIndex];

          if (currentMilestone && params.txHash) {
            setTransactions((txs) => [
              {
                id: `tx-ms-${Date.now()}`,
                type: 'bounty_payout',
                amountEth: currentMilestone.amountEth,
                counterparty: item.researcherHandle,
                txHash: params.txHash!,
                chainId: activeChainId,
                status: 'confirmed',
                timestamp: now,
              },
              ...txs,
            ]);
          }

          return {
            ...item,
            milestones: updatedMilestones,
            rewardPaidEth: releasedEth.toFixed(4),
            status: allReleased ? 'paid' : 'accepted',
            milestoneStage: allReleased ? 'payout_released' : 'triage_verified',
            payoutTxHash: params.txHash ?? item.payoutTxHash,
            updatedAt: now,
          };
        }),
      );
    },
    [activeChainId],
  );

  const raiseDisputeRecord = useCallback(
    async (params: {
      submission: VulnerabilitySubmission;
      initiatorAddress: string;
      reason: string;
      evidenceHash: string;
      onChainDisputeId?: number;
      txHash?: string;
    }): Promise<DisputeItem> => {
      try {
        await api.raiseDispute({
          submissionId: params.submission.id,
          reason: params.reason,
          onChainDisputeId: params.onChainDisputeId,
        });
      } catch (err) {
        if (!import.meta.env.DEV) throw err;
      }

      const item: DisputeItem = {
        id: `disp-${Date.now()}`,
        onChainDisputeId: params.onChainDisputeId,
        submissionId: params.submission.id,
        onChainSubmissionId: params.submission.onChainSubmissionId,
        bountyTitle: params.submission.bountyTitle,
        initiatorAddress: params.initiatorAddress,
        reason: params.reason,
        evidenceHash: params.evidenceHash,
        status: 'open',
        txHash: params.txHash,
        createdAt: new Date().toISOString(),
      };
      setDisputes((prev) => [item, ...prev]);
      setSubmissions((prev) =>
        prev.map((s) => (s.id === params.submission.id ? { ...s, status: 'disputed' } : s)),
      );
      return item;
    },
    [],
  );

  const resolveDisputeRecord = useCallback(
    (params: {
      disputeId: string;
      awardResearcher: boolean;
      resolutionNotes: string;
      txHash?: string;
    }) => {
      setDisputes((prev) =>
        prev.map((d) => {
          if (d.id !== params.disputeId) return d;
          setSubmissions((subs) =>
            subs.map((s) =>
              s.id === d.submissionId
                ? {
                    ...s,
                    status: params.awardResearcher ? 'paid' : 'rejected',
                    payoutTxHash: params.txHash ?? s.payoutTxHash,
                  }
                : s,
            ),
          );
          return {
            ...d,
            status: params.awardResearcher
              ? 'resolved_for_researcher'
              : 'resolved_for_organization',
            resolutionNotes: params.resolutionNotes,
            txHash: params.txHash ?? d.txHash,
          };
        }),
      );
    },
    [],
  );

  return (
    <DataContext.Provider
      value={{
        bounties,
        submissions,
        disputes,
        leaderboard,
        badges: import.meta.env.DEV ? DEV_BADGES : [],
        transactions,
        loading,
        error,
        dataSourceMode,
        refreshData,
        createBounty,
        updateBountyEscrowLocal,
        submitReport,
        reviewSubmission,
        releaseSubmissionMilestone,
        raiseDisputeRecord,
        resolveDisputeRecord,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}
