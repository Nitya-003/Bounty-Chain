// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IBountyChainTypes} from "./interfaces/IBountyChainTypes.sol";

/**
 * @title Reputation
 * @notice Non-transferable on-chain reputation ledger tracking researcher points, accepted/rejected reports,
 *         completed bounty milestones, total ETH earned, and rank tiers.
 */
contract Reputation is AccessControl, IBountyChainTypes {
    bytes32 public constant UPDATER_ROLE = keccak256("UPDATER_ROLE");

    mapping(address => ResearcherStats) private _stats;
    mapping(uint256 => bool) public submissionAcceptedAwarded;
    mapping(uint256 => Severity) public submissionAcceptedSeverity;
    mapping(uint256 => bool) public submissionRejectedCounted;
    mapping(uint256 => bool) public submissionPaidCounted;
    mapping(uint256 => mapping(uint256 => bool)) public milestoneCompletedCounted;

    address[] private _trackedResearchers;
    mapping(address => bool) private _isTracked;

    event ReputationPointsAwarded(
        address indexed researcher,
        uint256 indexed submissionId,
        Severity severity,
        uint256 pointsAwarded,
        uint256 totalPoints
    );
    event ReputationReconciled(
        address indexed researcher,
        uint256 indexed submissionId,
        bool accepted,
        Severity severity,
        uint256 totalPoints
    );
    event ReportRejectedRecorded(
        address indexed researcher,
        uint256 indexed submissionId,
        uint256 totalRejected
    );
    event MilestoneCompletedRecorded(
        address indexed researcher,
        uint256 indexed submissionId,
        uint256 indexed milestoneIndex,
        uint256 completedMilestones
    );
    event RewardStatsRecorded(
        address indexed researcher,
        uint256 indexed submissionId,
        uint256 rewardWei,
        uint256 totalRewardsWei
    );

    error ZeroAddress();
    error InvalidSubmissionId();
    error DuplicateReputationScoring(uint256 submissionId);
    error DuplicateMilestoneRecord(uint256 submissionId, uint256 milestoneIndex);

    constructor(address admin) {
        if (admin == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    function recordAcceptedReport(
        address researcher,
        uint256 submissionId,
        Severity severity
    ) external onlyRole(UPDATER_ROLE) {
        if (researcher == address(0)) revert ZeroAddress();
        if (submissionId == 0) revert InvalidSubmissionId();
        if (submissionAcceptedAwarded[submissionId]) {
            revert DuplicateReputationScoring(submissionId);
        }

        _recordAccepted(researcher, submissionId, severity);
    }

    function recordRejectedReport(
        address researcher,
        uint256 submissionId
    ) external onlyRole(UPDATER_ROLE) {
        if (researcher == address(0)) revert ZeroAddress();
        if (submissionId == 0) revert InvalidSubmissionId();
        if (
            submissionRejectedCounted[submissionId] ||
            submissionAcceptedAwarded[submissionId]
        ) {
            revert DuplicateReputationScoring(submissionId);
        }

        _recordRejected(researcher, submissionId);
    }

    /**
     * @notice Reconciles researcher reputation when a previously reviewed (including ACCEPTED) submission
     *         is finalized through dispute arbitration, reversing or adjusting prior scoring cleanly.
     */
    function reconcileDisputeOutcome(
        address researcher,
        uint256 submissionId,
        bool accepted,
        Severity newSeverity
    ) external onlyRole(UPDATER_ROLE) {
        if (researcher == address(0)) revert ZeroAddress();
        if (submissionId == 0) revert InvalidSubmissionId();
        _ensureTracked(researcher);

        ResearcherStats storage stats = _stats[researcher];

        if (!submissionAcceptedAwarded[submissionId]) {
            if (accepted) {
                _recordAccepted(researcher, submissionId, newSeverity);
            } else if (!submissionRejectedCounted[submissionId]) {
                _recordRejected(researcher, submissionId);
            }
        } else {
            Severity prevSeverity = submissionAcceptedSeverity[submissionId];
            if (accepted) {
                if (newSeverity != prevSeverity) {
                    uint256 prevPts = pointsForSeverity(prevSeverity);
                    uint256 nextPts = pointsForSeverity(newSeverity);
                    stats.points = stats.points >= prevPts ? stats.points - prevPts + nextPts : nextPts;
                    _decrementSeverityCounter(stats, prevSeverity);
                    _incrementSeverityCounter(stats, newSeverity);
                    submissionAcceptedSeverity[submissionId] = newSeverity;
                    stats.lastUpdatedAt = uint64(block.timestamp);
                }
            } else {
                uint256 prevPts = pointsForSeverity(prevSeverity);
                stats.points = stats.points >= prevPts ? stats.points - prevPts : 0;
                if (stats.acceptedReports > 0) {
                    stats.acceptedReports -= 1;
                }
                _decrementSeverityCounter(stats, prevSeverity);
                submissionAcceptedAwarded[submissionId] = false;
                if (!submissionRejectedCounted[submissionId]) {
                    _recordRejected(researcher, submissionId);
                } else {
                    stats.lastUpdatedAt = uint64(block.timestamp);
                }
            }
        }

        emit ReputationReconciled(researcher, submissionId, accepted, newSeverity, stats.points);
    }

    function _recordAccepted(
        address researcher,
        uint256 submissionId,
        Severity severity
    ) private {
        submissionAcceptedAwarded[submissionId] = true;
        submissionAcceptedSeverity[submissionId] = severity;
        _ensureTracked(researcher);

        ResearcherStats storage stats = _stats[researcher];
        if (submissionRejectedCounted[submissionId]) {
            submissionRejectedCounted[submissionId] = false;
            if (stats.rejectedReports > 0) {
                stats.rejectedReports -= 1;
            }
        }

        uint256 points = pointsForSeverity(severity);
        stats.points += points;
        stats.acceptedReports += 1;
        stats.lastUpdatedAt = uint64(block.timestamp);
        _incrementSeverityCounter(stats, severity);

        emit ReputationPointsAwarded(researcher, submissionId, severity, points, stats.points);
    }

    function _recordRejected(address researcher, uint256 submissionId) private {
        submissionRejectedCounted[submissionId] = true;
        _ensureTracked(researcher);

        ResearcherStats storage stats = _stats[researcher];
        stats.rejectedReports += 1;
        stats.lastUpdatedAt = uint64(block.timestamp);

        emit ReportRejectedRecorded(researcher, submissionId, stats.rejectedReports);
    }

    function _incrementSeverityCounter(ResearcherStats storage stats, Severity severity) private {
        if (severity == Severity.CRITICAL) {
            stats.criticalCount += 1;
        } else if (severity == Severity.HIGH) {
            stats.highCount += 1;
        } else if (severity == Severity.MEDIUM) {
            stats.mediumCount += 1;
        } else {
            stats.lowCount += 1;
        }
    }

    function _decrementSeverityCounter(ResearcherStats storage stats, Severity severity) private {
        if (severity == Severity.CRITICAL && stats.criticalCount > 0) {
            stats.criticalCount -= 1;
        } else if (severity == Severity.HIGH && stats.highCount > 0) {
            stats.highCount -= 1;
        } else if (severity == Severity.MEDIUM && stats.mediumCount > 0) {
            stats.mediumCount -= 1;
        } else if (severity == Severity.LOW && stats.lowCount > 0) {
            stats.lowCount -= 1;
        }
    }

    function recordMilestoneCompleted(
        address researcher,
        uint256 submissionId,
        uint256 milestoneIndex
    ) external onlyRole(UPDATER_ROLE) {
        if (researcher == address(0)) revert ZeroAddress();
        if (submissionId == 0) revert InvalidSubmissionId();
        if (milestoneCompletedCounted[submissionId][milestoneIndex]) {
            revert DuplicateMilestoneRecord(submissionId, milestoneIndex);
        }

        milestoneCompletedCounted[submissionId][milestoneIndex] = true;
        _ensureTracked(researcher);

        ResearcherStats storage stats = _stats[researcher];
        stats.completedMilestones += 1;
        stats.lastUpdatedAt = uint64(block.timestamp);

        emit MilestoneCompletedRecorded(
            researcher,
            submissionId,
            milestoneIndex,
            stats.completedMilestones
        );
    }

    function recordRewardEarned(
        address researcher,
        uint256 submissionId,
        uint256 rewardWei
    ) external onlyRole(UPDATER_ROLE) {
        if (researcher == address(0)) revert ZeroAddress();
        if (submissionId == 0) revert InvalidSubmissionId();
        _ensureTracked(researcher);

        ResearcherStats storage stats = _stats[researcher];
        stats.totalRewardsWei += rewardWei;
        stats.lastUpdatedAt = uint64(block.timestamp);

        if (!submissionPaidCounted[submissionId]) {
            submissionPaidCounted[submissionId] = true;
            stats.paidReports += 1;
        }

        emit RewardStatsRecorded(researcher, submissionId, rewardWei, stats.totalRewardsWei);
    }

    function getResearcherStats(address researcher) external view returns (ResearcherStats memory) {
        return _stats[researcher];
    }

    function getResearcherRankTier(address researcher) external view returns (string memory) {
        uint256 pts = _stats[researcher].points;
        if (pts >= 500) return "Apex Auditor";
        if (pts >= 200) return "Guardian";
        if (pts >= 75) return "Specialist";
        if (pts > 0) return "Sentinel";
        return "Unranked";
    }

    function getTrackedResearchersCount() external view returns (uint256) {
        return _trackedResearchers.length;
    }

    function getTrackedResearcherAt(uint256 index) external view returns (address) {
        return _trackedResearchers[index];
    }

    function pointsForSeverity(Severity severity) public pure returns (uint256) {
        if (severity == Severity.CRITICAL) return 100;
        if (severity == Severity.HIGH) return 50;
        if (severity == Severity.MEDIUM) return 25;
        return 10;
    }

    function _ensureTracked(address researcher) private {
        if (!_isTracked[researcher]) {
            _isTracked[researcher] = true;
            _trackedResearchers.push(researcher);
        }
    }
}
