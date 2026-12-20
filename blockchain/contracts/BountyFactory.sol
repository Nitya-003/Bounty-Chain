// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IBountyChainTypes} from "./interfaces/IBountyChainTypes.sol";

/**
 * @title BountyFactory
 * @notice Creates and tracks decentralized cybersecurity bounty campaigns and non-confidential metadata hashes.
 */
contract BountyFactory is AccessControl, Pausable, IBountyChainTypes {
    bytes32 public constant ORGANIZATION_ROLE = keccak256("ORGANIZATION_ROLE");
    bytes32 public constant GOVERNANCE_ROLE = keccak256("GOVERNANCE_ROLE");

    uint256 public nextBountyId = 1;

    mapping(uint256 => BountyCampaign) private _bounties;
    mapping(address => uint256[]) private _organizationBounties;

    event OrganizationAuthorized(address indexed organization, address indexed admin);
    event OrganizationRevoked(address indexed organization, address indexed admin);
    event BountyCreated(
        uint256 indexed bountyId,
        address indexed organization,
        string title,
        bytes32 metadataHash,
        bytes32 scopeHash,
        uint256 maxRewardWei,
        uint64 deadline
    );
    event BountyMetadataUpdated(
        uint256 indexed bountyId,
        bytes32 newMetadataHash,
        bytes32 newScopeHash
    );
    event BountyStatusUpdated(
        uint256 indexed bountyId,
        BountyStatus previousStatus,
        BountyStatus newStatus
    );

    error UnauthorizedCreator();
    error UnauthorizedOrganization();
    error ZeroAddress();
    error EmptyTitle();
    error InvalidHash();
    error InvalidReward();
    error InvalidDeadline();
    error BountyNotFound();
    error InvalidStatusTransition(BountyStatus currentStatus, BountyStatus requestedStatus);

    constructor(address admin) {
        if (admin == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(GOVERNANCE_ROLE, admin);
    }

    function authorizeOrganization(address organization) external onlyRole(GOVERNANCE_ROLE) {
        if (organization == address(0)) revert ZeroAddress();
        _grantRole(ORGANIZATION_ROLE, organization);
        emit OrganizationAuthorized(organization, msg.sender);
    }

    function revokeOrganization(address organization) external onlyRole(GOVERNANCE_ROLE) {
        if (organization == address(0)) revert ZeroAddress();
        _revokeRole(ORGANIZATION_ROLE, organization);
        emit OrganizationRevoked(organization, msg.sender);
    }

    function createBounty(
        string calldata title,
        bytes32 metadataHash,
        bytes32 scopeHash,
        uint256 maxRewardWei,
        uint64 deadline
    ) external whenNotPaused returns (uint256 bountyId) {
        if (!hasRole(ORGANIZATION_ROLE, msg.sender)) revert UnauthorizedCreator();
        if (bytes(title).length == 0) revert EmptyTitle();
        if (metadataHash == bytes32(0) || scopeHash == bytes32(0)) revert InvalidHash();
        if (maxRewardWei == 0) revert InvalidReward();
        if (deadline <= block.timestamp) revert InvalidDeadline();

        bountyId = nextBountyId++;
        _bounties[bountyId] = BountyCampaign({
            id: bountyId,
            organization: msg.sender,
            title: title,
            metadataHash: metadataHash,
            scopeHash: scopeHash,
            maxRewardWei: maxRewardWei,
            deadline: deadline,
            status: BountyStatus.ACTIVE,
            createdAt: uint64(block.timestamp)
        });

        _organizationBounties[msg.sender].push(bountyId);

        emit BountyCreated(
            bountyId,
            msg.sender,
            title,
            metadataHash,
            scopeHash,
            maxRewardWei,
            deadline
        );
    }

    function updateBountyMetadata(
        uint256 bountyId,
        bytes32 newMetadataHash,
        bytes32 newScopeHash
    ) external whenNotPaused {
        BountyCampaign storage bounty = _bounties[bountyId];
        if (bounty.id == 0) revert BountyNotFound();
        if (bounty.organization != msg.sender) revert UnauthorizedOrganization();
        if (bounty.status == BountyStatus.CANCELLED || bounty.status == BountyStatus.COMPLETED) {
            revert InvalidStatusTransition(bounty.status, bounty.status);
        }
        if (newMetadataHash == bytes32(0) || newScopeHash == bytes32(0)) revert InvalidHash();

        bounty.metadataHash = newMetadataHash;
        bounty.scopeHash = newScopeHash;

        emit BountyMetadataUpdated(bountyId, newMetadataHash, newScopeHash);
    }

    function setBountyStatus(uint256 bountyId, BountyStatus newStatus) external {
        BountyCampaign storage bounty = _bounties[bountyId];
        if (bounty.id == 0) revert BountyNotFound();
        if (bounty.organization != msg.sender && !hasRole(GOVERNANCE_ROLE, msg.sender)) {
            revert UnauthorizedOrganization();
        }

        BountyStatus current = bounty.status;
        if (current == BountyStatus.CANCELLED || current == BountyStatus.COMPLETED) {
            revert InvalidStatusTransition(current, newStatus);
        }
        if (current == newStatus) {
            revert InvalidStatusTransition(current, newStatus);
        }

        bounty.status = newStatus;
        emit BountyStatusUpdated(bountyId, current, newStatus);
    }

    function getBounty(uint256 bountyId) external view returns (BountyCampaign memory) {
        BountyCampaign memory bounty = _bounties[bountyId];
        if (bounty.id == 0) revert BountyNotFound();
        return bounty;
    }

    function getOrganizationBounties(address organization) external view returns (uint256[] memory) {
        return _organizationBounties[organization];
    }

    function isBountyActive(uint256 bountyId) external view returns (bool) {
        BountyCampaign memory bounty = _bounties[bountyId];
        return
            bounty.id != 0 &&
            bounty.status == BountyStatus.ACTIVE &&
            block.timestamp <= bounty.deadline;
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }
}
