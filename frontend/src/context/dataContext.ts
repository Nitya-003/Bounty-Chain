import { createContext, useContext } from 'react';
import type { HybridEncryptedEnvelope } from '../services/reportCrypto';
import type {
  AchievementBadge,
  BountyProgram,
  DifficultyLevel,
  DisputeItem,
  LeaderboardEntry,
  MilestoneStage,
  SeverityLevel,
  SeverityRewardTier,
  SubmissionStatus,
  TransactionRecord,
  VulnerabilityCategory,
  VulnerabilitySubmission,
} from '../types';

export interface CreateBountyInput {
  onChainBountyId?: number;
  txHash?: string;
  title: string;
  summary: string;
  organizationName: string;
  organizationAddress: string;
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
}

export interface SubmitReportInput {
  bounty: BountyProgram;
  researcherHandle: string;
  researcherAddress: string;
  category: string;
  severity: SeverityLevel;
  reportHash: string;
  attachmentsCount: number;
  retentionDays?: number;
  encryptedEnvelope: HybridEncryptedEnvelope;
  pinToIpfs?: boolean;
  onChainSubmissionId?: number;
  localDecryptedPreview?: {
    title: string;
    affectedAsset: string;
    description: string;
    reproductionSteps: string;
    impact: string;
    remediation: string;
  };
}

export interface ReviewSubmissionInput {
  submissionId: string;
  status: SubmissionStatus;
  milestoneStage: MilestoneStage;
  agreedRewardEth?: string;
  rewardPaidEth?: string;
  payoutTxHash?: string;
  reviewNotes?: string;
  milestones?: VulnerabilitySubmission['milestones'];
}

export type DataSourceMode = 'live' | 'development-fallback';

export interface DataContextValue {
  bounties: BountyProgram[];
  submissions: VulnerabilitySubmission[];
  disputes: DisputeItem[];
  leaderboard: LeaderboardEntry[];
  badges: AchievementBadge[];
  transactions: TransactionRecord[];
  loading: boolean;
  error: string | null;
  dataSourceMode: DataSourceMode;
  refreshData: () => Promise<void>;
  createBounty: (input: CreateBountyInput) => Promise<BountyProgram>;
  updateBountyEscrowLocal: (
    bountyId: string,
    newBalanceEth: string,
    status?: 'active' | 'cancelled',
  ) => void;
  submitReport: (input: SubmitReportInput) => Promise<VulnerabilitySubmission>;
  reviewSubmission: (input: ReviewSubmissionInput) => void;
  releaseSubmissionMilestone: (params: {
    submissionId: string;
    milestoneIndex: number;
    txHash?: string;
  }) => void;
  raiseDisputeRecord: (params: {
    submission: VulnerabilitySubmission;
    initiatorAddress: string;
    reason: string;
    evidenceHash: string;
    onChainDisputeId?: number;
    txHash?: string;
  }) => Promise<DisputeItem>;
  resolveDisputeRecord: (params: {
    disputeId: string;
    awardResearcher: boolean;
    resolutionNotes: string;
    txHash?: string;
  }) => void;
}

export const DataContext = createContext<DataContextValue | undefined>(undefined);

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) {
    throw new Error('useData must be used inside DataProvider');
  }
  return ctx;
}
