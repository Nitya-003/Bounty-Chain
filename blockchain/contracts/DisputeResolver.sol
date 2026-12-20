// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IBountyChainTypes} from "./interfaces/IBountyChainTypes.sol";
import {
    IBountyEscrow,
    IBountyFactory,
    ISubmissionRegistry
} from "./interfaces/IBountyContracts.sol";

/**
 * @title DisputeResolver
 * @notice Handles escalated triage disputes between researchers and organizations with authorized arbitration.
 */
contract DisputeResolver is AccessControl, Pausable, ReentrancyGuard, IBountyChainTypes {
    bytes32 public constant ARBITRATOR_ROLE = keccak256("ARBITRATOR_ROLE");

    IBountyFactory public immutable bountyFactory;
    ISubmissionRegistry public immutable submissionRegistry;
    IBountyEscrow public immutable bountyEscrow;

    uint256 public nextDisputeId = 1;

    mapping(uint256 => DisputeRecord) private _disputes;
    mapping(uint256 => uint256) public activeDisputeForSubmission;
    mapping(uint256 => bool) public disputeFinalizedForSubmission;

    event DisputeRaised(
        uint256 indexed disputeId,
        uint256 indexed submissionId,
        uint256 indexed bountyId,
        address initiator,
        bytes32 evidenceHash
    );
    event DisputeStatusChanged(
        uint256 indexed disputeId,
        DisputeStatus previousStatus,
        DisputeStatus newStatus
    );
    event DisputeResolved(
        uint256 indexed disputeId,
        uint256 indexed submissionId,
        bool awardedToResearcher,
        uint256 payoutWei,
        bytes32 resolutionHash
    );

    error ZeroAddress();
    error InvalidHash();
    error UnauthorizedDisputeParty();
    error DisputeAlreadyActive();
    error DisputeAlreadyFinalized();
    error DisputeNotFound();
    error InvalidDisputeState(DisputeStatus currentStatus);
    error InvalidPayoutAmount();

    constructor(
        address admin,
        address arbitrator,
        address bountyFactoryAddress,
        address submissionRegistryAddress,
        address bountyEscrowAddress
    ) {
        if (
            admin == address(0) ||
            arbitrator == address(0) ||
            bountyFactoryAddress == address(0) ||
            submissionRegistryAddress == address(0) ||
            bountyEscrowAddress == address(0)
        ) {
            revert ZeroAddress();
        }

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ARBITRATOR_ROLE, arbitrator);

        bountyFactory = IBountyFactory(bountyFactoryAddress);
        submissionRegistry = ISubmissionRegistry(submissionRegistryAddress);
        bountyEscrow = IBountyEscrow(bountyEscrowAddress);
    }

    function raiseDispute(
        uint256 submissionId,
        bytes32 evidenceHash
    ) external whenNotPaused returns (uint256 disputeId) {
        if (evidenceHash == bytes32(0)) revert InvalidHash();
        if (activeDisputeForSubmission[submissionId] != 0) revert DisputeAlreadyActive();
        if (disputeFinalizedForSubmission[submissionId]) revert DisputeAlreadyFinalized();

        SubmissionRecord memory sub = submissionRegistry.getSubmission(submissionId);
        BountyCampaign memory bounty = bountyFactory.getBounty(sub.bountyId);

        if (msg.sender != sub.researcher && msg.sender != bounty.organization) {
            revert UnauthorizedDisputeParty();
        }

        disputeId = nextDisputeId++;
        activeDisputeForSubmission[submissionId] = disputeId;

        _disputes[disputeId] = DisputeRecord({
            id: disputeId,
            submissionId: submissionId,
            bountyId: sub.bountyId,
            initiator: msg.sender,
            evidenceHash: evidenceHash,
            resolutionHash: bytes32(0),
            status: DisputeStatus.OPEN,
            createdAt: uint64(block.timestamp),
            resolvedAt: 0
        });

        bountyEscrow.notifyDisputeOpened(sub.bountyId);
        submissionRegistry.markDisputed(submissionId);

        emit DisputeRaised(disputeId, submissionId, sub.bountyId, msg.sender, evidenceHash);
    }

    function startArbitration(uint256 disputeId) external onlyRole(ARBITRATOR_ROLE) {
        DisputeRecord storage dispute = _disputes[disputeId];
        if (dispute.id == 0) revert DisputeNotFound();
        if (dispute.status != DisputeStatus.OPEN) revert InvalidDisputeState(dispute.status);

        dispute.status = DisputeStatus.UNDER_ARBITRATION;
        emit DisputeStatusChanged(disputeId, DisputeStatus.OPEN, DisputeStatus.UNDER_ARBITRATION);
    }

    function resolveDispute(
        uint256 disputeId,
        bool awardResearcher,
        uint256 payoutWei,
        Severity finalSeverity,
        bytes32 resolutionHash
    ) external onlyRole(ARBITRATOR_ROLE) nonReentrant whenNotPaused {
        if (resolutionHash == bytes32(0)) revert InvalidHash();

        DisputeRecord storage dispute = _disputes[disputeId];
        if (dispute.id == 0) revert DisputeNotFound();
        if (
            dispute.status != DisputeStatus.OPEN &&
            dispute.status != DisputeStatus.UNDER_ARBITRATION
        ) {
            revert InvalidDisputeState(dispute.status);
        }

        SubmissionRecord memory sub = submissionRegistry.getSubmission(dispute.submissionId);
        BountyCampaign memory bounty = bountyFactory.getBounty(dispute.bountyId);

        dispute.resolutionHash = resolutionHash;
        dispute.resolvedAt = uint64(block.timestamp);
        dispute.status = awardResearcher
            ? DisputeStatus.RESOLVED_FOR_RESEARCHER
            : DisputeStatus.RESOLVED_FOR_ORGANIZATION;
        activeDisputeForSubmission[dispute.submissionId] = 0;
        disputeFinalizedForSubmission[dispute.submissionId] = true;

        bountyEscrow.cancelMilestonePlanForDispute(dispute.submissionId);
        bountyEscrow.notifyDisputeClosed(dispute.bountyId);

        if (awardResearcher) {
            if (payoutWei == 0 || payoutWei > bounty.maxRewardWei) revert InvalidPayoutAmount();

            submissionRegistry.resolveDisputeDecision(
                dispute.submissionId,
                true,
                payoutWei,
                finalSeverity
            );
            bountyEscrow.releaseDisputePayout(
                dispute.bountyId,
                dispute.submissionId,
                sub.researcher,
                payoutWei,
                finalSeverity
            );
        } else {
            submissionRegistry.resolveDisputeDecision(
                dispute.submissionId,
                false,
                0,
                finalSeverity
            );
        }

        emit DisputeResolved(
            disputeId,
            dispute.submissionId,
            awardResearcher,
            awardResearcher ? payoutWei : 0,
            resolutionHash
        );
    }

    function getDispute(uint256 disputeId) external view returns (DisputeRecord memory) {
        DisputeRecord memory dispute = _disputes[disputeId];
        if (dispute.id == 0) revert DisputeNotFound();
        return dispute;
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }
}
