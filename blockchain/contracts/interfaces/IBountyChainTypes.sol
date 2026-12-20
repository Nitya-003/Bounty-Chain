// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IBountyChainTypes {
    enum BountyStatus {
        ACTIVE,
        PAUSED,
        CANCELLED,
        COMPLETED
    }

    enum SubmissionStatus {
        PENDING,
        UNDER_REVIEW,
        ACCEPTED,
        REJECTED,
        PAID,
        DISPUTED
    }

    enum Severity {
        LOW,
        MEDIUM,
        HIGH,
        CRITICAL
    }

    enum DisputeStatus {
        OPEN,
        UNDER_ARBITRATION,
        RESOLVED_FOR_RESEARCHER,
        RESOLVED_FOR_ORGANIZATION,
        DISMISSED
    }

    struct BountyCampaign {
        uint256 id;
        address organization;
        string title;
        bytes32 metadataHash;
        bytes32 scopeHash;
        uint256 maxRewardWei;
        uint64 deadline;
        BountyStatus status;
        uint64 createdAt;
    }

    struct SubmissionRecord {
        uint256 id;
        uint256 bountyId;
        address researcher;
        bytes32 metadataHash;
        bytes32 reportHash;
        Severity claimedSeverity;
        Severity confirmedSeverity;
        SubmissionStatus status;
        uint256 agreedRewardWei;
        uint256 paidRewardWei;
        uint64 submittedAt;
        uint64 updatedAt;
    }

    struct ResearcherStats {
        uint256 points;
        uint256 acceptedReports;
        uint256 rejectedReports;
        uint256 paidReports;
        uint256 completedMilestones;
        uint256 totalRewardsWei;
        uint256 criticalCount;
        uint256 highCount;
        uint256 mediumCount;
        uint256 lowCount;
        uint64 lastUpdatedAt;
    }

    struct DisputeRecord {
        uint256 id;
        uint256 submissionId;
        uint256 bountyId;
        address initiator;
        bytes32 evidenceHash;
        bytes32 resolutionHash;
        DisputeStatus status;
        uint64 createdAt;
        uint64 resolvedAt;
    }
}
