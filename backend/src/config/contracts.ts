export const BOUNTY_FACTORY_ABI = [
  'event BountyCreated(uint256 indexed bountyId, address indexed organization, string title, bytes32 metadataHash, bytes32 scopeHash, uint256 maxRewardWei, uint64 deadline)',
  'event BountyStatusUpdated(uint256 indexed bountyId, uint8 previousStatus, uint8 newStatus)',
  'function getBounty(uint256 bountyId) view returns (tuple(uint256 id, address organization, string title, bytes32 metadataHash, bytes32 scopeHash, uint256 maxRewardWei, uint64 deadline, uint8 status, uint64 createdAt))',
];

export const BOUNTY_ESCROW_ABI = [
  'event EscrowDeposited(uint256 indexed bountyId, address indexed organization, uint256 amountWei, uint256 newAvailableBalance)',
  'event RewardReleased(uint256 indexed bountyId, uint256 indexed submissionId, address indexed researcher, uint256 amountWei, bool isPartial)',
  'event MilestonePlanCreated(uint256 indexed bountyId, uint256 indexed submissionId, uint256 milestoneCount, uint256 totalAmountWei)',
  'event MilestonePlanCancelledForDispute(uint256 indexed bountyId, uint256 indexed submissionId, uint256 unlockedWei)',
  'event MilestoneReleased(uint256 indexed bountyId, uint256 indexed submissionId, uint256 indexed milestoneIndex, address researcher, uint256 amountWei)',
  'event EscrowRefunded(uint256 indexed bountyId, address indexed organization, uint256 amountWei)',
  'function availableBalance(uint256 bountyId) view returns (uint256)',
  'function lockedForMilestones(uint256 bountyId) view returns (uint256)',
  'function totalDeposited(uint256 bountyId) view returns (uint256)',
  'function totalReleased(uint256 bountyId) view returns (uint256)',
  'function totalRefunded(uint256 bountyId) view returns (uint256)',
];

export const SUBMISSION_REGISTRY_ABI = [
  'event SubmissionRegistered(uint256 indexed submissionId, uint256 indexed bountyId, address indexed researcher, bytes32 metadataHash, bytes32 reportHash, uint8 claimedSeverity)',
  'event SubmissionStatusUpdated(uint256 indexed submissionId, uint8 previousStatus, uint8 newStatus, address indexed actor)',
  'event SubmissionPaymentRecorded(uint256 indexed submissionId, uint256 partialAmountWei, uint256 totalPaidWei, uint256 agreedRewardWei)',
];

export const REPUTATION_ABI = [
  'event ReputationPointsAwarded(address indexed researcher, uint256 indexed submissionId, uint8 severity, uint256 pointsAwarded, uint256 totalPoints)',
  'event ReputationReconciled(address indexed researcher, uint256 indexed submissionId, bool accepted, uint8 severity, uint256 totalPoints)',
  'event ReportRejectedRecorded(address indexed researcher, uint256 indexed submissionId, uint256 totalRejected)',
  'event MilestoneCompletedRecorded(address indexed researcher, uint256 indexed submissionId, uint256 indexed milestoneIndex, uint256 completedMilestones)',
  'event RewardStatsRecorded(address indexed researcher, uint256 indexed submissionId, uint256 rewardWei, uint256 totalRewardsWei)',
  'function getResearcherStats(address researcher) view returns (tuple(uint256 points, uint256 acceptedReports, uint256 rejectedReports, uint256 paidReports, uint256 completedMilestones, uint256 totalRewardsWei, uint256 criticalCount, uint256 highCount, uint256 mediumCount, uint256 lowCount, uint64 lastUpdatedAt))',
  'function getResearcherRankTier(address researcher) view returns (string)',
];

export const DISPUTE_RESOLVER_ABI = [
  'event DisputeRaised(uint256 indexed disputeId, uint256 indexed submissionId, uint256 indexed bountyId, address initiator, bytes32 evidenceHash)',
  'event DisputeResolved(uint256 indexed disputeId, uint256 indexed submissionId, bool awardedToResearcher, uint256 payoutWei, bytes32 resolutionHash)',
];
