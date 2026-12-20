// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IBountyChainTypes} from "./interfaces/IBountyChainTypes.sol";
import {
    IBountyFactory,
    IReputation,
    ISubmissionRegistry
} from "./interfaces/IBountyContracts.sol";

/**
 * @title BountyEscrow
 * @notice Securely holds organization ETH escrow deposits and executes full, partial, milestone, dispute, and refund transfers.
 */
contract BountyEscrow is AccessControl, Pausable, ReentrancyGuard, IBountyChainTypes {
    bytes32 public constant DISPUTE_RESOLVER_ROLE = keccak256("DISPUTE_RESOLVER_ROLE");

    struct Milestone {
        string label;
        uint8 percentage;
        uint256 amountWei;
        bool released;
    }

    IBountyFactory public immutable bountyFactory;
    ISubmissionRegistry public immutable submissionRegistry;
    IReputation public immutable reputation;

    uint256 public minDepositWei = 0.01 ether;

    mapping(uint256 => uint256) public totalDeposited;
    mapping(uint256 => uint256) public availableBalance;
    mapping(uint256 => uint256) public lockedForMilestones;
    mapping(uint256 => uint256) public totalReleased;
    mapping(uint256 => uint256) public totalRefunded;
    mapping(uint256 => uint256) public activeDisputesCount;

    mapping(uint256 => bool) public hasMilestonePlan;
    mapping(uint256 => Milestone[]) private _milestones;

    event MilestonePlanCancelledForDispute(
        uint256 indexed bountyId,
        uint256 indexed submissionId,
        uint256 unlockedWei
    );

    event EscrowDeposited(
        uint256 indexed bountyId,
        address indexed organization,
        uint256 amountWei,
        uint256 newAvailableBalance
    );
    event RewardReleased(
        uint256 indexed bountyId,
        uint256 indexed submissionId,
        address indexed researcher,
        uint256 amountWei,
        bool isPartial
    );
    event MilestonePlanCreated(
        uint256 indexed bountyId,
        uint256 indexed submissionId,
        uint256 milestoneCount,
        uint256 totalAmountWei
    );
    event MilestoneReleased(
        uint256 indexed bountyId,
        uint256 indexed submissionId,
        uint256 indexed milestoneIndex,
        address researcher,
        uint256 amountWei
    );
    event EscrowRefunded(
        uint256 indexed bountyId,
        address indexed organization,
        uint256 amountWei
    );
    event MinDepositUpdated(uint256 previousMinWei, uint256 newMinWei);

    error ZeroAddress();
    error UnauthorizedDepositor();
    error UnauthorizedOrganization();
    error BountyNotOpenForDeposits();
    error InvalidDepositAmount(uint256 sentWei, uint256 requiredWei);
    error SubmissionBountyMismatch();
    error SubmissionNotPayable();
    error InsufficientEscrowBalance(uint256 availableWei, uint256 requiredWei);
    error InvalidAmount();
    error MilestonePlanAlreadyExists();
    error MilestonePlanActive();
    error InvalidMilestoneConfiguration();
    error InvalidMilestonePercentages(uint256 totalPercentage);
    error MilestoneAlreadyReleased();
    error MilestoneNotFound();
    error RefundNotEligible();
    error ActiveDisputeBlocksRefund();
    error NoRefundableBalance();
    error EthTransferFailed();

    constructor(
        address admin,
        address bountyFactoryAddress,
        address submissionRegistryAddress,
        address reputationAddress
    ) {
        if (
            admin == address(0) ||
            bountyFactoryAddress == address(0) ||
            submissionRegistryAddress == address(0) ||
            reputationAddress == address(0)
        ) {
            revert ZeroAddress();
        }
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        bountyFactory = IBountyFactory(bountyFactoryAddress);
        submissionRegistry = ISubmissionRegistry(submissionRegistryAddress);
        reputation = IReputation(reputationAddress);
    }

    function setMinDepositWei(uint256 newMinWei) external onlyRole(DEFAULT_ADMIN_ROLE) {
        uint256 previous = minDepositWei;
        minDepositWei = newMinWei;
        emit MinDepositUpdated(previous, newMinWei);
    }

    function deposit(uint256 bountyId) external payable nonReentrant whenNotPaused {
        _processDeposit(bountyId, msg.value);
    }

    function depositExact(
        uint256 bountyId,
        uint256 expectedAmountWei
    ) external payable nonReentrant whenNotPaused {
        if (msg.value != expectedAmountWei) {
            revert InvalidDepositAmount(msg.value, expectedAmountWei);
        }
        _processDeposit(bountyId, msg.value);
    }

    function releaseReward(
        uint256 bountyId,
        uint256 submissionId
    ) external nonReentrant whenNotPaused {
        BountyCampaign memory bounty = bountyFactory.getBounty(bountyId);
        if (msg.sender != bounty.organization) revert UnauthorizedOrganization();

        SubmissionRecord memory sub = submissionRegistry.getSubmission(submissionId);
        if (sub.bountyId != bountyId) revert SubmissionBountyMismatch();
        if (sub.status != SubmissionStatus.ACCEPTED) revert SubmissionNotPayable();
        if (hasMilestonePlan[submissionId]) revert MilestonePlanActive();

        uint256 remainingWei = sub.agreedRewardWei - sub.paidRewardWei;
        if (remainingWei == 0) revert InvalidAmount();
        if (availableBalance[bountyId] < remainingWei) {
            revert InsufficientEscrowBalance(availableBalance[bountyId], remainingWei);
        }

        availableBalance[bountyId] -= remainingWei;
        totalReleased[bountyId] += remainingWei;

        submissionRegistry.recordPayment(submissionId, remainingWei);
        reputation.recordRewardEarned(sub.researcher, submissionId, remainingWei);

        emit RewardReleased(bountyId, submissionId, sub.researcher, remainingWei, false);

        _safeTransferEth(sub.researcher, remainingWei);
    }

    function releasePartialReward(
        uint256 bountyId,
        uint256 submissionId,
        uint256 partialAmountWei
    ) external nonReentrant whenNotPaused {
        if (partialAmountWei == 0) revert InvalidAmount();

        BountyCampaign memory bounty = bountyFactory.getBounty(bountyId);
        if (msg.sender != bounty.organization) revert UnauthorizedOrganization();

        SubmissionRecord memory sub = submissionRegistry.getSubmission(submissionId);
        if (sub.bountyId != bountyId) revert SubmissionBountyMismatch();
        if (sub.status != SubmissionStatus.ACCEPTED) revert SubmissionNotPayable();
        if (hasMilestonePlan[submissionId]) revert MilestonePlanActive();
        if (availableBalance[bountyId] < partialAmountWei) {
            revert InsufficientEscrowBalance(availableBalance[bountyId], partialAmountWei);
        }

        availableBalance[bountyId] -= partialAmountWei;
        totalReleased[bountyId] += partialAmountWei;

        submissionRegistry.recordPayment(submissionId, partialAmountWei);
        reputation.recordRewardEarned(sub.researcher, submissionId, partialAmountWei);

        emit RewardReleased(bountyId, submissionId, sub.researcher, partialAmountWei, true);

        _safeTransferEth(sub.researcher, partialAmountWei);
    }

    function createMilestonePlan(
        uint256 bountyId,
        uint256 submissionId,
        uint256[] calldata milestoneAmounts
    ) external nonReentrant whenNotPaused {
        if (milestoneAmounts.length == 0 || milestoneAmounts.length > 10) {
            revert InvalidMilestoneConfiguration();
        }
        if (hasMilestonePlan[submissionId]) revert MilestonePlanAlreadyExists();

        BountyCampaign memory bounty = bountyFactory.getBounty(bountyId);
        if (msg.sender != bounty.organization) revert UnauthorizedOrganization();

        SubmissionRecord memory sub = submissionRegistry.getSubmission(submissionId);
        if (sub.bountyId != bountyId) revert SubmissionBountyMismatch();
        if (sub.status != SubmissionStatus.ACCEPTED || sub.paidRewardWei != 0) {
            revert SubmissionNotPayable();
        }

        uint256 totalPlanWei = 0;
        for (uint256 i = 0; i < milestoneAmounts.length; i++) {
            uint256 amt = milestoneAmounts[i];
            if (amt == 0) revert InvalidMilestoneConfiguration();
            totalPlanWei += amt;
            _milestones[submissionId].push(
                Milestone({label: "Milestone", percentage: 0, amountWei: amt, released: false})
            );
        }

        if (totalPlanWei != sub.agreedRewardWei) revert InvalidMilestoneConfiguration();
        if (availableBalance[bountyId] < totalPlanWei) {
            revert InsufficientEscrowBalance(availableBalance[bountyId], totalPlanWei);
        }

        hasMilestonePlan[submissionId] = true;
        availableBalance[bountyId] -= totalPlanWei;
        lockedForMilestones[bountyId] += totalPlanWei;

        emit MilestonePlanCreated(bountyId, submissionId, milestoneAmounts.length, totalPlanWei);
    }

    function createMilestonePlanByPercentages(
        uint256 bountyId,
        uint256 submissionId,
        uint8[] calldata percentages,
        string[] calldata labels
    ) external nonReentrant whenNotPaused {
        if (
            percentages.length == 0 ||
            percentages.length > 10 ||
            percentages.length != labels.length
        ) {
            revert InvalidMilestoneConfiguration();
        }
        if (hasMilestonePlan[submissionId]) revert MilestonePlanAlreadyExists();

        BountyCampaign memory bounty = bountyFactory.getBounty(bountyId);
        if (msg.sender != bounty.organization) revert UnauthorizedOrganization();

        SubmissionRecord memory sub = submissionRegistry.getSubmission(submissionId);
        if (sub.bountyId != bountyId) revert SubmissionBountyMismatch();
        if (sub.status != SubmissionStatus.ACCEPTED || sub.paidRewardWei != 0) {
            revert SubmissionNotPayable();
        }

        uint256 totalPercent = 0;
        for (uint256 i = 0; i < percentages.length; i++) {
            if (percentages[i] == 0) revert InvalidMilestoneConfiguration();
            totalPercent += percentages[i];
        }
        if (totalPercent != 100) revert InvalidMilestonePercentages(totalPercent);

        uint256 totalAgreed = sub.agreedRewardWei;
        if (availableBalance[bountyId] < totalAgreed) {
            revert InsufficientEscrowBalance(availableBalance[bountyId], totalAgreed);
        }

        uint256 allocated = 0;
        for (uint256 i = 0; i < percentages.length; i++) {
            uint256 amt = (i == percentages.length - 1)
                ? (totalAgreed - allocated)
                : ((totalAgreed * percentages[i]) / 100);
            if (amt == 0) revert InvalidMilestoneConfiguration();
            allocated += amt;
            _milestones[submissionId].push(
                Milestone({
                    label: labels[i],
                    percentage: percentages[i],
                    amountWei: amt,
                    released: false
                })
            );
        }

        hasMilestonePlan[submissionId] = true;
        availableBalance[bountyId] -= totalAgreed;
        lockedForMilestones[bountyId] += totalAgreed;

        emit MilestonePlanCreated(bountyId, submissionId, percentages.length, totalAgreed);
    }

    function releaseMilestone(
        uint256 submissionId,
        uint256 milestoneIndex
    ) external nonReentrant whenNotPaused {
        if (!hasMilestonePlan[submissionId]) revert MilestoneNotFound();
        Milestone[] storage plan = _milestones[submissionId];
        if (milestoneIndex >= plan.length) revert MilestoneNotFound();

        Milestone storage milestone = plan[milestoneIndex];
        if (milestone.released) revert MilestoneAlreadyReleased();

        SubmissionRecord memory sub = submissionRegistry.getSubmission(submissionId);
        BountyCampaign memory bounty = bountyFactory.getBounty(sub.bountyId);

        if (
            msg.sender != bounty.organization && !hasRole(DISPUTE_RESOLVER_ROLE, msg.sender)
        ) {
            revert UnauthorizedOrganization();
        }
        if (sub.status != SubmissionStatus.ACCEPTED) revert SubmissionNotPayable();

        uint256 amountWei = milestone.amountWei;
        milestone.released = true;
        lockedForMilestones[sub.bountyId] -= amountWei;
        totalReleased[sub.bountyId] += amountWei;

        submissionRegistry.recordPayment(submissionId, amountWei);
        reputation.recordMilestoneCompleted(sub.researcher, submissionId, milestoneIndex);
        reputation.recordRewardEarned(sub.researcher, submissionId, amountWei);

        emit MilestoneReleased(sub.bountyId, submissionId, milestoneIndex, sub.researcher, amountWei);

        _safeTransferEth(sub.researcher, amountWei);
    }

    function notifyDisputeOpened(uint256 bountyId) external onlyRole(DISPUTE_RESOLVER_ROLE) {
        activeDisputesCount[bountyId] += 1;
    }

    function notifyDisputeClosed(uint256 bountyId) external onlyRole(DISPUTE_RESOLVER_ROLE) {
        if (activeDisputesCount[bountyId] > 0) {
            activeDisputesCount[bountyId] -= 1;
        }
    }

    /**
     * @notice Unlocks any unreleased milestone escrow back to availableBalance when arbitration resolves a disputed submission.
     */
    function cancelMilestonePlanForDispute(
        uint256 submissionId
    ) external onlyRole(DISPUTE_RESOLVER_ROLE) returns (uint256 unlockedWei) {
        if (!hasMilestonePlan[submissionId]) return 0;

        SubmissionRecord memory sub = submissionRegistry.getSubmission(submissionId);
        Milestone[] storage plan = _milestones[submissionId];
        for (uint256 i = 0; i < plan.length; i++) {
            if (!plan[i].released) {
                unlockedWei += plan[i].amountWei;
            }
        }

        delete _milestones[submissionId];
        hasMilestonePlan[submissionId] = false;

        if (unlockedWei > 0) {
            lockedForMilestones[sub.bountyId] -= unlockedWei;
            availableBalance[sub.bountyId] += unlockedWei;
        }

        emit MilestonePlanCancelledForDispute(sub.bountyId, submissionId, unlockedWei);
    }

    function releaseDisputePayout(
        uint256 bountyId,
        uint256 submissionId,
        address researcher,
        uint256 amountWei,
        Severity /* finalSeverity */
    ) external onlyRole(DISPUTE_RESOLVER_ROLE) nonReentrant whenNotPaused {
        if (researcher == address(0)) revert ZeroAddress();
        if (amountWei == 0) revert InvalidAmount();
        SubmissionRecord memory sub = submissionRegistry.getSubmission(submissionId);
        if (sub.bountyId != bountyId || sub.researcher != researcher) {
            revert SubmissionBountyMismatch();
        }
        if (availableBalance[bountyId] < amountWei) {
            revert InsufficientEscrowBalance(availableBalance[bountyId], amountWei);
        }

        availableBalance[bountyId] -= amountWei;
        totalReleased[bountyId] += amountWei;

        submissionRegistry.recordPayment(submissionId, amountWei);
        reputation.recordRewardEarned(researcher, submissionId, amountWei);

        emit RewardReleased(bountyId, submissionId, researcher, amountWei, false);

        _safeTransferEth(researcher, amountWei);
    }

    function refundRemainingBalance(uint256 bountyId) external nonReentrant {
        BountyCampaign memory bounty = bountyFactory.getBounty(bountyId);
        if (msg.sender != bounty.organization) revert UnauthorizedOrganization();
        if (activeDisputesCount[bountyId] > 0) revert ActiveDisputeBlocksRefund();

        bool eligible = bounty.status == BountyStatus.CANCELLED ||
            bounty.status == BountyStatus.COMPLETED ||
            block.timestamp > bounty.deadline;
        if (!eligible) revert RefundNotEligible();

        uint256 refundAmount = availableBalance[bountyId];
        if (refundAmount == 0) revert NoRefundableBalance();

        availableBalance[bountyId] = 0;
        totalRefunded[bountyId] += refundAmount;

        emit EscrowRefunded(bountyId, bounty.organization, refundAmount);

        _safeTransferEth(bounty.organization, refundAmount);
    }

    function getMilestones(uint256 submissionId) external view returns (Milestone[] memory) {
        return _milestones[submissionId];
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    function _processDeposit(uint256 bountyId, uint256 amountWei) private {
        BountyCampaign memory bounty = bountyFactory.getBounty(bountyId);
        if (msg.sender != bounty.organization) revert UnauthorizedDepositor();
        if (bounty.status != BountyStatus.ACTIVE && bounty.status != BountyStatus.PAUSED) {
            revert BountyNotOpenForDeposits();
        }
        if (amountWei < minDepositWei) {
            revert InvalidDepositAmount(amountWei, minDepositWei);
        }

        totalDeposited[bountyId] += amountWei;
        availableBalance[bountyId] += amountWei;

        emit EscrowDeposited(bountyId, msg.sender, amountWei, availableBalance[bountyId]);
    }

    function _safeTransferEth(address recipient, uint256 amountWei) private {
        (bool ok, ) = payable(recipient).call{value: amountWei}("");
        if (!ok) revert EthTransferFailed();
    }
}
