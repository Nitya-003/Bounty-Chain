# BountyChain Smart Contracts Reference

> **Network Scope**: Experimental contracts targeting local Hardhat (`31337`) and Ethereum Sepolia (`11155111`). Do not deploy to Ethereum Mainnet without a full third-party audit.

For deep security assumptions, known risks, and the pre-mainnet audit checklist, see [blockchain/ARCHITECTURE.md](file:///e:/Bounty-Chain/blockchain/ARCHITECTURE.md).

---

## Contract Summary

| Contract             | File                                                                                          | Inheritance                                    | Purpose                                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `BountyFactory`      | [BountyFactory.sol](file:///e:/Bounty-Chain/blockchain/contracts/BountyFactory.sol)           | `AccessControl`, `Pausable`                    | Organization allowlisting, campaign creation, non-confidential `metadataHash` & `scopeHash` tracking                                       |
| `BountyEscrow`       | [BountyEscrow.sol](file:///e:/Bounty-Chain/blockchain/contracts/BountyEscrow.sol)             | `AccessControl`, `Pausable`, `ReentrancyGuard` | ETH deposits, full/partial/percentage-milestone payouts, dispute payouts, refunds                                                          |
| `SubmissionRegistry` | [SubmissionRegistry.sol](file:///e:/Bounty-Chain/blockchain/contracts/SubmissionRegistry.sol) | `AccessControl`, `Pausable`                    | Unique `reportHash` registry, state machine (`PENDING`, `UNDER_REVIEW`, `ACCEPTED`, `REJECTED`, `PAID`, `DISPUTED`), double-pay prevention |
| `Reputation`         | [Reputation.sol](file:///e:/Bounty-Chain/blockchain/contracts/Reputation.sol)                 | `AccessControl`                                | Severity-weighted scoring (`10/25/50/100`), accepted/rejected/milestone counters, rank tiers                                               |
| `DisputeResolver`    | [DisputeResolver.sol](file:///e:/Bounty-Chain/blockchain/contracts/DisputeResolver.sol)       | `AccessControl`, `Pausable`, `ReentrancyGuard` | Escalation from eligible parties and `ARBITRATOR_ROLE` settlement                                                                          |

---

## Role-Based Access Control Matrix

| Role                    | Contract             | Granted To                           | Capabilities                                                                                     |
| ----------------------- | -------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `GOVERNANCE_ROLE`       | `BountyFactory`      | Deployer / Multisig                  | `authorizeOrganization`, `revokeOrganization`, pause/administer status                           |
| `ORGANIZATION_ROLE`     | `BountyFactory`      | Approved Organizations               | `createBounty`                                                                                   |
| `UPDATER_ROLE`          | `Reputation`         | `SubmissionRegistry`, `BountyEscrow` | `recordAcceptedReport`, `recordRejectedReport`, `recordMilestoneCompleted`, `recordRewardEarned` |
| `ESCROW_ROLE`           | `SubmissionRegistry` | `BountyEscrow`                       | `recordPayment`                                                                                  |
| `DISPUTE_ROLE`          | `SubmissionRegistry` | `DisputeResolver`                    | `markDisputed`, `resolveDisputeDecision`                                                         |
| `DISPUTE_RESOLVER_ROLE` | `BountyEscrow`       | `DisputeResolver`                    | `releaseDisputePayout`, `releaseMilestone`                                                       |
| `ARBITRATOR_ROLE`       | `DisputeResolver`    | Arbitrator / Council                 | `startArbitration`, `resolveDispute`                                                             |

---

## Key State Transitions & Invariants

1. **Report Confidentiality**: Only `bytes32 metadataHash` and `bytes32 reportHash` enter `SubmissionRegistry`; zero plaintext vulnerability content is stored on-chain.
2. **Duplicate Prevention**: `usedReportHashes[reportHash]` blocks duplicate commitments; `submissionAcceptedAwarded[submissionId]` and `submissionRejectedCounted[submissionId]` prevent duplicate reputation scoring.
3. **Milestone Conservation**: `createMilestonePlanByPercentages` enforces `percentages.length in [1..10]`, every percentage `> 0`, `sum == 100`, and moves `agreedRewardWei` from `availableBalance[bountyId]` to `lockedForMilestones[bountyId]`, isolating milestone funds from `refundRemainingBalance`.
4. **Reentrancy & CEI**: Every ETH transfer in `BountyEscrow` reduces balances and updates state before invoking `.call{value: ...}("")`, protected by OpenZeppelin `ReentrancyGuard`.

---

## Reputation Scoring Table

| Severity   | Points | Rank Tier Thresholds (`getResearcherRankTier`) |
| ---------- | ------ | ---------------------------------------------- |
| `LOW`      | `+10`  | `0 pts` → `Unranked`                           |
| `MEDIUM`   | `+25`  | `1–74 pts` → `Sentinel`                        |
| `HIGH`     | `+50`  | `75–199 pts` → `Specialist`                    |
| `CRITICAL` | `+100` | `200–499 pts` → `Guardian`                     |
| —          | —      | `500+ pts` → `Apex Auditor`                    |
