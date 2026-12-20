// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IBountyEscrowTarget {
    function releaseReward(uint256 bountyId, uint256 submissionId) external;
    function refundRemainingBalance(uint256 bountyId) external;
}

interface ISubmissionRegistryTarget {
    function registerSubmission(
        uint256 bountyId,
        bytes32 metadataHash,
        bytes32 reportHash,
        uint8 claimedSeverity
    ) external returns (uint256);
}

interface IBountyFactoryTarget {
    function createBounty(
        string calldata title,
        bytes32 metadataHash,
        bytes32 scopeHash,
        uint256 maxRewardWei,
        uint64 deadline
    ) external returns (uint256);

    function setBountyStatus(uint256 bountyId, uint8 newStatus) external;
}

/**
 * @title ReentrantAttacker
 * @notice Test-only contract used in Hardhat security tests to simulate ETH receive-hook reentrancy attacks.
 */
contract ReentrantAttacker {
    enum AttackMode {
        NONE,
        REENTER_REFUND,
        REENTER_RELEASE
    }

    IBountyEscrowTarget public immutable escrow;
    ISubmissionRegistryTarget public immutable registry;
    IBountyFactoryTarget public immutable factory;

    AttackMode public mode;
    uint256 public targetBountyId;
    uint256 public targetSubmissionId;
    uint256 public attackAttempts;
    bool public reentrantCallSucceeded;

    constructor(address escrowAddress, address registryAddress, address factoryAddress) {
        escrow = IBountyEscrowTarget(escrowAddress);
        registry = ISubmissionRegistryTarget(registryAddress);
        factory = IBountyFactoryTarget(factoryAddress);
    }

    function submitReportAsAttacker(
        uint256 bountyId,
        bytes32 metadataHash,
        bytes32 reportHash
    ) external returns (uint256) {
        return registry.registerSubmission(bountyId, metadataHash, reportHash, 3);
    }

    function createBountyAsAttacker(
        string calldata title,
        bytes32 metadataHash,
        bytes32 scopeHash,
        uint256 maxRewardWei,
        uint64 deadline
    ) external returns (uint256) {
        return factory.createBounty(title, metadataHash, scopeHash, maxRewardWei, deadline);
    }

    function depositToEscrow(uint256 bountyId) external payable {
        (bool ok, ) = address(escrow).call{value: msg.value}(
            abi.encodeWithSignature("deposit(uint256)", bountyId)
        );
        require(ok, "Deposit failed");
    }

    function cancelBountyAndAttemptReentrantRefund(uint256 bountyId) external {
        factory.setBountyStatus(bountyId, 2); // CANCELLED
        mode = AttackMode.REENTER_REFUND;
        targetBountyId = bountyId;
        attackAttempts = 0;
        reentrantCallSucceeded = false;
        escrow.refundRemainingBalance(bountyId);
    }

    function armReleaseReentrancy(uint256 bountyId, uint256 submissionId) external {
        mode = AttackMode.REENTER_RELEASE;
        targetBountyId = bountyId;
        targetSubmissionId = submissionId;
        attackAttempts = 0;
        reentrantCallSucceeded = false;
    }

    receive() external payable {
        if (mode == AttackMode.REENTER_REFUND && attackAttempts == 0) {
            attackAttempts += 1;
            (bool ok, ) = address(escrow).call(
                abi.encodeWithSignature("refundRemainingBalance(uint256)", targetBountyId)
            );
            reentrantCallSucceeded = ok;
        } else if (mode == AttackMode.REENTER_RELEASE && attackAttempts == 0) {
            attackAttempts += 1;
            (bool ok, ) = address(escrow).call(
                abi.encodeWithSignature(
                    "releaseReward(uint256,uint256)",
                    targetBountyId,
                    targetSubmissionId
                )
            );
            reentrantCallSucceeded = ok;
        }
    }
}
