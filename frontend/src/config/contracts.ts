import { frontendEnv } from './env';

export const BOUNTY_FACTORY_ABI = [
  'function authorizeOrganization(address organization) external',
  'function hasRole(bytes32 role, address account) view returns (bool)',
  'function ORGANIZATION_ROLE() view returns (bytes32)',
  'function createBounty(string title, bytes32 metadataHash, bytes32 scopeHash, uint256 maxRewardWei, uint64 deadline) returns (uint256)',
  'function setBountyStatus(uint256 bountyId, uint8 newStatus)',
  'function getBounty(uint256 bountyId) view returns (tuple(uint256 id, address organization, string title, bytes32 metadataHash, bytes32 scopeHash, uint256 maxRewardWei, uint64 deadline, uint8 status, uint64 createdAt))',
  'function nextBountyId() view returns (uint256)',
  'event BountyCreated(uint256 indexed bountyId, address indexed organization, string title, bytes32 metadataHash, bytes32 scopeHash, uint256 maxRewardWei, uint64 deadline)',
  'event BountyStatusUpdated(uint256 indexed bountyId, uint8 previousStatus, uint8 newStatus)',
] as const;

export const BOUNTY_ESCROW_ABI = [
  'function deposit(uint256 bountyId) payable',
  'function releaseReward(uint256 bountyId, uint256 submissionId)',
  'function releasePartialReward(uint256 bountyId, uint256 submissionId, uint256 partialAmountWei)',
  'function createMilestonePlan(uint256 bountyId, uint256 submissionId, uint256[] milestoneAmounts)',
  'function createMilestonePlanByPercentages(uint256 bountyId, uint256 submissionId, uint8[] percentages, string[] labels)',
  'function releaseMilestone(uint256 submissionId, uint256 milestoneIndex)',
  'function refundRemainingBalance(uint256 bountyId)',
  'function availableBalance(uint256 bountyId) view returns (uint256)',
  'function lockedForMilestones(uint256 bountyId) view returns (uint256)',
  'function totalDeposited(uint256 bountyId) view returns (uint256)',
  'function totalReleased(uint256 bountyId) view returns (uint256)',
  'function totalRefunded(uint256 bountyId) view returns (uint256)',
  'function getMilestones(uint256 submissionId) view returns (tuple(string label, uint8 percentage, uint256 amountWei, bool released)[])',
  'event EscrowDeposited(uint256 indexed bountyId, address indexed organization, uint256 amountWei, uint256 newAvailableBalance)',
  'event RewardReleased(uint256 indexed bountyId, uint256 indexed submissionId, address indexed researcher, uint256 amountWei, bool isPartial)',
  'event MilestonePlanCreated(uint256 indexed bountyId, uint256 indexed submissionId, uint256 milestoneCount, uint256 totalAmountWei)',
  'event MilestoneReleased(uint256 indexed bountyId, uint256 indexed submissionId, uint256 indexed milestoneIndex, address researcher, uint256 amountWei)',
  'event EscrowRefunded(uint256 indexed bountyId, address indexed organization, uint256 amountWei)',
] as const;

export const SUBMISSION_REGISTRY_ABI = [
  'function registerSubmission(uint256 bountyId, bytes32 metadataHash, bytes32 reportHash, uint8 claimedSeverity) returns (uint256)',
  'function markUnderReview(uint256 submissionId)',
  'function acceptSubmission(uint256 submissionId, uint8 confirmedSeverity, uint256 agreedRewardWei)',
  'function rejectSubmission(uint256 submissionId)',
  'function getSubmission(uint256 submissionId) view returns (tuple(uint256 id, uint256 bountyId, address researcher, bytes32 metadataHash, bytes32 reportHash, uint8 claimedSeverity, uint8 confirmedSeverity, uint8 status, uint256 agreedRewardWei, uint256 paidRewardWei, uint64 submittedAt, uint64 updatedAt))',
  'event SubmissionRegistered(uint256 indexed submissionId, uint256 indexed bountyId, address indexed researcher, bytes32 metadataHash, bytes32 reportHash, uint8 claimedSeverity)',
  'event SubmissionStatusUpdated(uint256 indexed submissionId, uint8 previousStatus, uint8 newStatus, address indexed actor)',
  'event SubmissionPaymentRecorded(uint256 indexed submissionId, uint256 partialAmountWei, uint256 totalPaidWei, uint256 agreedRewardWei)',
] as const;

export const REPUTATION_ABI = [
  'function getResearcherStats(address researcher) view returns (tuple(uint256 points, uint256 acceptedReports, uint256 rejectedReports, uint256 paidReports, uint256 completedMilestones, uint256 totalRewardsWei, uint256 criticalCount, uint256 highCount, uint256 mediumCount, uint256 lowCount, uint64 lastUpdatedAt))',
  'function getResearcherRankTier(address researcher) view returns (string)',
  'event ReputationPointsAwarded(address indexed researcher, uint256 indexed submissionId, uint8 severity, uint256 pointsAwarded, uint256 totalPoints)',
  'event ReportRejectedRecorded(address indexed researcher, uint256 indexed submissionId, uint256 totalRejected)',
  'event MilestoneCompletedRecorded(address indexed researcher, uint256 indexed submissionId, uint256 indexed milestoneIndex, uint256 completedMilestones)',
  'event RewardStatsRecorded(address indexed researcher, uint256 indexed submissionId, uint256 rewardWei, uint256 totalRewardsWei)',
] as const;

export const DISPUTE_RESOLVER_ABI = [
  'function raiseDispute(uint256 submissionId, bytes32 evidenceHash) returns (uint256)',
  'function startArbitration(uint256 disputeId)',
  'function resolveDispute(uint256 disputeId, bool awardResearcher, uint256 payoutWei, uint8 finalSeverity, bytes32 resolutionHash)',
  'function getDispute(uint256 disputeId) view returns (tuple(uint256 id, uint256 submissionId, uint256 bountyId, address initiator, bytes32 evidenceHash, bytes32 resolutionHash, uint8 status, uint64 createdAt, uint64 resolvedAt))',
  'function activeDisputeForSubmission(uint256 submissionId) view returns (uint256)',
  'event DisputeRaised(uint256 indexed disputeId, uint256 indexed submissionId, uint256 indexed bountyId, address initiator, bytes32 evidenceHash)',
  'event DisputeStatusChanged(uint256 indexed disputeId, uint8 previousStatus, uint8 newStatus)',
  'event DisputeResolved(uint256 indexed disputeId, uint256 indexed submissionId, bool awardedToResearcher, uint256 payoutWei, bytes32 resolutionHash)',
] as const;

export type ContractKey = 'factory' | 'escrow' | 'registry' | 'reputation' | 'dispute';

export const CONTRACT_ADDRESSES: Record<ContractKey, string> = {
  factory: frontendEnv.bountyFactoryAddress,
  escrow: frontendEnv.bountyEscrowAddress,
  registry: frontendEnv.submissionRegistryAddress,
  reputation: frontendEnv.reputationContractAddress,
  dispute: frontendEnv.disputeResolverAddress,
};

export function areContractsConfigured(): boolean {
  return Boolean(
    CONTRACT_ADDRESSES.factory &&
    CONTRACT_ADDRESSES.escrow &&
    CONTRACT_ADDRESSES.registry &&
    CONTRACT_ADDRESSES.reputation &&
    CONTRACT_ADDRESSES.dispute,
  );
}
