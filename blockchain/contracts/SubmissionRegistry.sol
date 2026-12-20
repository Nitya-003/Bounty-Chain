// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IBountyChainTypes} from "./interfaces/IBountyChainTypes.sol";
import {IBountyFactory, IReputation} from "./interfaces/IBountyContracts.sol";

/**
 * @title SubmissionRegistry
 * @notice Manages non-confidential vulnerability submission hashes, lifecycle states, and anti-double-pay accounting.
 */
contract SubmissionRegistry is AccessControl, Pausable, IBountyChainTypes {
    bytes32 public constant ESCROW_ROLE = keccak256("ESCROW_ROLE");
    bytes32 public constant DISPUTE_ROLE = keccak256("DISPUTE_ROLE");

    IBountyFactory public immutable bountyFactory;
    IReputation public immutable reputation;

    uint256 public nextSubmissionId = 1;

    mapping(uint256 => SubmissionRecord) private _submissions;
    mapping(bytes32 => bool) public usedReportHashes;
    mapping(uint256 => uint256[]) private _bountySubmissions;
    mapping(address => uint256[]) private _researcherSubmissions;

    event SubmissionRegistered(
        uint256 indexed submissionId,
        uint256 indexed bountyId,
        address indexed researcher,
        bytes32 metadataHash,
        bytes32 reportHash,
        Severity claimedSeverity
    );
    event SubmissionStatusUpdated(
        uint256 indexed submissionId,
        SubmissionStatus previousStatus,
        SubmissionStatus newStatus,
        address indexed actor
    );
    event SubmissionPaymentRecorded(
        uint256 indexed submissionId,
        uint256 partialAmountWei,
        uint256 totalPaidWei,
        uint256 agreedRewardWei
    );

    error ZeroAddress();
    error BountyNotActive();
    error SelfSubmissionNotAllowed();
    error InvalidHash();
    error DuplicateReportHash();
    error SubmissionNotFound();
    error UnauthorizedOrganization();
    error InvalidRewardAmount();
    error InvalidStatusTransition(SubmissionStatus currentStatus, SubmissionStatus requestedStatus);
    error AlreadyPaid();
    error ExceedsAgreedReward(uint256 requestedTotal, uint256 agreedReward);

    constructor(address admin, address bountyFactoryAddress, address reputationAddress) {
        if (
            admin == address(0) ||
            bountyFactoryAddress == address(0) ||
            reputationAddress == address(0)
        ) {
            revert ZeroAddress();
        }
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        bountyFactory = IBountyFactory(bountyFactoryAddress);
        reputation = IReputation(reputationAddress);
    }

    function registerSubmission(
        uint256 bountyId,
        bytes32 metadataHash,
        bytes32 reportHash,
        Severity claimedSeverity
    ) external whenNotPaused returns (uint256 submissionId) {
        if (!bountyFactory.isBountyActive(bountyId)) revert BountyNotActive();

        BountyCampaign memory bounty = bountyFactory.getBounty(bountyId);
        if (msg.sender == bounty.organization) revert SelfSubmissionNotAllowed();
        if (metadataHash == bytes32(0) || reportHash == bytes32(0)) revert InvalidHash();
        if (usedReportHashes[reportHash]) revert DuplicateReportHash();

        usedReportHashes[reportHash] = true;
        submissionId = nextSubmissionId++;

        _submissions[submissionId] = SubmissionRecord({
            id: submissionId,
            bountyId: bountyId,
            researcher: msg.sender,
            metadataHash: metadataHash,
            reportHash: reportHash,
            claimedSeverity: claimedSeverity,
            confirmedSeverity: claimedSeverity,
            status: SubmissionStatus.PENDING,
            agreedRewardWei: 0,
            paidRewardWei: 0,
            submittedAt: uint64(block.timestamp),
            updatedAt: uint64(block.timestamp)
        });

        _bountySubmissions[bountyId].push(submissionId);
        _researcherSubmissions[msg.sender].push(submissionId);

        emit SubmissionRegistered(
            submissionId,
            bountyId,
            msg.sender,
            metadataHash,
            reportHash,
            claimedSeverity
        );
    }

    function markUnderReview(uint256 submissionId) external whenNotPaused {
        SubmissionRecord storage sub = _submissions[submissionId];
        if (sub.id == 0) revert SubmissionNotFound();

        BountyCampaign memory bounty = bountyFactory.getBounty(sub.bountyId);
        if (msg.sender != bounty.organization) revert UnauthorizedOrganization();
        if (sub.status != SubmissionStatus.PENDING) {
            revert InvalidStatusTransition(sub.status, SubmissionStatus.UNDER_REVIEW);
        }

        SubmissionStatus previous = sub.status;
        sub.status = SubmissionStatus.UNDER_REVIEW;
        sub.updatedAt = uint64(block.timestamp);

        emit SubmissionStatusUpdated(submissionId, previous, SubmissionStatus.UNDER_REVIEW, msg.sender);
    }

    function acceptSubmission(
        uint256 submissionId,
        Severity confirmedSeverity,
        uint256 agreedRewardWei
    ) external whenNotPaused {
        SubmissionRecord storage sub = _submissions[submissionId];
        if (sub.id == 0) revert SubmissionNotFound();

        BountyCampaign memory bounty = bountyFactory.getBounty(sub.bountyId);
        if (msg.sender != bounty.organization) revert UnauthorizedOrganization();
        if (bounty.status == BountyStatus.CANCELLED) revert BountyNotActive();
        if (sub.status != SubmissionStatus.PENDING && sub.status != SubmissionStatus.UNDER_REVIEW) {
            revert InvalidStatusTransition(sub.status, SubmissionStatus.ACCEPTED);
        }
        if (agreedRewardWei == 0 || agreedRewardWei > bounty.maxRewardWei) {
            revert InvalidRewardAmount();
        }

        SubmissionStatus previous = sub.status;
        sub.status = SubmissionStatus.ACCEPTED;
        sub.confirmedSeverity = confirmedSeverity;
        sub.agreedRewardWei = agreedRewardWei;
        sub.updatedAt = uint64(block.timestamp);

        reputation.recordAcceptedReport(sub.researcher, submissionId, confirmedSeverity);

        emit SubmissionStatusUpdated(submissionId, previous, SubmissionStatus.ACCEPTED, msg.sender);
    }

    function rejectSubmission(uint256 submissionId) external whenNotPaused {
        SubmissionRecord storage sub = _submissions[submissionId];
        if (sub.id == 0) revert SubmissionNotFound();

        BountyCampaign memory bounty = bountyFactory.getBounty(sub.bountyId);
        if (msg.sender != bounty.organization) revert UnauthorizedOrganization();
        if (bounty.status == BountyStatus.CANCELLED) revert BountyNotActive();
        if (sub.status != SubmissionStatus.PENDING && sub.status != SubmissionStatus.UNDER_REVIEW) {
            revert InvalidStatusTransition(sub.status, SubmissionStatus.REJECTED);
        }

        SubmissionStatus previous = sub.status;
        sub.status = SubmissionStatus.REJECTED;
        sub.updatedAt = uint64(block.timestamp);

        reputation.recordRejectedReport(sub.researcher, submissionId);

        emit SubmissionStatusUpdated(submissionId, previous, SubmissionStatus.REJECTED, msg.sender);
    }

    function recordPayment(
        uint256 submissionId,
        uint256 amountWei
    ) external onlyRole(ESCROW_ROLE) {
        SubmissionRecord storage sub = _submissions[submissionId];
        if (sub.id == 0) revert SubmissionNotFound();
        if (sub.status == SubmissionStatus.PAID) revert AlreadyPaid();
        if (sub.status != SubmissionStatus.ACCEPTED) {
            revert InvalidStatusTransition(sub.status, SubmissionStatus.PAID);
        }
        if (amountWei == 0) revert InvalidRewardAmount();

        uint256 nextPaidTotal = sub.paidRewardWei + amountWei;
        if (nextPaidTotal > sub.agreedRewardWei) {
            revert ExceedsAgreedReward(nextPaidTotal, sub.agreedRewardWei);
        }

        sub.paidRewardWei = nextPaidTotal;
        sub.updatedAt = uint64(block.timestamp);

        emit SubmissionPaymentRecorded(submissionId, amountWei, nextPaidTotal, sub.agreedRewardWei);

        if (nextPaidTotal == sub.agreedRewardWei) {
            SubmissionStatus previous = sub.status;
            sub.status = SubmissionStatus.PAID;
            emit SubmissionStatusUpdated(submissionId, previous, SubmissionStatus.PAID, msg.sender);
        }
    }

    function markDisputed(uint256 submissionId) external onlyRole(DISPUTE_ROLE) {
        SubmissionRecord storage sub = _submissions[submissionId];
        if (sub.id == 0) revert SubmissionNotFound();
        if (
            sub.status != SubmissionStatus.UNDER_REVIEW &&
            sub.status != SubmissionStatus.REJECTED &&
            sub.status != SubmissionStatus.ACCEPTED
        ) {
            revert InvalidStatusTransition(sub.status, SubmissionStatus.DISPUTED);
        }
        if (sub.paidRewardWei > 0) revert AlreadyPaid();

        SubmissionStatus previous = sub.status;
        sub.status = SubmissionStatus.DISPUTED;
        sub.updatedAt = uint64(block.timestamp);

        emit SubmissionStatusUpdated(submissionId, previous, SubmissionStatus.DISPUTED, msg.sender);
    }

    function resolveDisputeDecision(
        uint256 submissionId,
        bool accepted,
        uint256 agreedRewardWei,
        Severity finalSeverity
    ) external onlyRole(DISPUTE_ROLE) {
        SubmissionRecord storage sub = _submissions[submissionId];
        if (sub.id == 0) revert SubmissionNotFound();
        if (sub.status != SubmissionStatus.DISPUTED) {
            revert InvalidStatusTransition(
                sub.status,
                accepted ? SubmissionStatus.ACCEPTED : SubmissionStatus.REJECTED
            );
        }

        SubmissionStatus previous = sub.status;
        sub.updatedAt = uint64(block.timestamp);

        if (accepted) {
            if (agreedRewardWei == 0) revert InvalidRewardAmount();
            sub.status = SubmissionStatus.ACCEPTED;
            sub.confirmedSeverity = finalSeverity;
            sub.agreedRewardWei = agreedRewardWei;
            reputation.reconcileDisputeOutcome(sub.researcher, submissionId, true, finalSeverity);
            emit SubmissionStatusUpdated(
                submissionId,
                previous,
                SubmissionStatus.ACCEPTED,
                msg.sender
            );
        } else {
            sub.status = SubmissionStatus.REJECTED;
            sub.agreedRewardWei = 0;
            reputation.reconcileDisputeOutcome(sub.researcher, submissionId, false, finalSeverity);
            emit SubmissionStatusUpdated(
                submissionId,
                previous,
                SubmissionStatus.REJECTED,
                msg.sender
            );
        }
    }

    function getSubmission(uint256 submissionId) external view returns (SubmissionRecord memory) {
        SubmissionRecord memory sub = _submissions[submissionId];
        if (sub.id == 0) revert SubmissionNotFound();
        return sub;
    }

    function getBountySubmissions(uint256 bountyId) external view returns (uint256[] memory) {
        return _bountySubmissions[bountyId];
    }

    function getResearcherSubmissions(address researcher) external view returns (uint256[] memory) {
        return _researcherSubmissions[researcher];
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }
}
