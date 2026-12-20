// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IBountyChainTypes} from "./IBountyChainTypes.sol";

interface IBountyFactory is IBountyChainTypes {
    function getBounty(uint256 bountyId) external view returns (BountyCampaign memory);
    function isBountyActive(uint256 bountyId) external view returns (bool);
}

interface ISubmissionRegistry is IBountyChainTypes {
    function getSubmission(uint256 submissionId) external view returns (SubmissionRecord memory);
    function recordPayment(uint256 submissionId, uint256 amountWei) external;
    function markDisputed(uint256 submissionId) external;
    function resolveDisputeDecision(
        uint256 submissionId,
        bool accepted,
        uint256 agreedRewardWei,
        Severity finalSeverity
    ) external;
}

interface IReputation is IBountyChainTypes {
    function recordAcceptedReport(
        address researcher,
        uint256 submissionId,
        Severity severity
    ) external;

    function recordRejectedReport(address researcher, uint256 submissionId) external;

    function recordMilestoneCompleted(
        address researcher,
        uint256 submissionId,
        uint256 milestoneIndex
    ) external;

    function recordRewardEarned(
        address researcher,
        uint256 submissionId,
        uint256 rewardWei
    ) external;

    function reconcileDisputeOutcome(
        address researcher,
        uint256 submissionId,
        bool accepted,
        Severity newSeverity
    ) external;

    function submissionRejectedCounted(uint256 submissionId) external view returns (bool);
}

interface IBountyEscrow is IBountyChainTypes {
    function notifyDisputeOpened(uint256 bountyId) external;
    function notifyDisputeClosed(uint256 bountyId) external;
    function cancelMilestonePlanForDispute(uint256 submissionId) external returns (uint256 unlockedWei);

    function releaseDisputePayout(
        uint256 bountyId,
        uint256 submissionId,
        address researcher,
        uint256 amountWei,
        Severity finalSeverity
    ) external;
}
