# BountyChain Smart Contract Architecture & Security Specification

Solidity version: `^0.8.24` (compiled with `0.8.28` in Hardhat)  
Security primitives: OpenZeppelin Contracts v5 (`AccessControl`, `Pausable`, `ReentrancyGuard`)

---

## 1. Contract Overview & Role Topology

```text
  [BountyFactory]  <--- reads campaign & org ownership ---  [BountyEscrow]
         ^                                                       |
         |                                                       | ESCROW_ROLE
  reads campaign                                                 v
         |                                             [SubmissionRegistry]
         |                                                       ^
  [DisputeResolver] --- DISPUTE_ROLE / DISPUTE_RESOLVER_ROLE ----+
         |
         +--- UPDATER_ROLE ---> [Reputation] <--- UPDATER_ROLE -- [BountyEscrow]
```

| Contract                 | Core Responsibilities                                                                                                                           | Access Control Roles                                         |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `BountyFactory.sol`      | Organization allowlisting, campaign registration, non-confidential `metadataHash` & `scopeHash` tracking, status lifecycle                      | `DEFAULT_ADMIN_ROLE`, `GOVERNANCE_ROLE`, `ORGANIZATION_ROLE` |
| `BountyEscrow.sol`       | ETH deposits, per-bounty accounting, full/partial payouts, milestone locking & payouts, dispute payouts, refunds                                | `DEFAULT_ADMIN_ROLE`, `DISPUTE_RESOLVER_ROLE`                |
| `SubmissionRegistry.sol` | Hash-only report commitments, duplicate hash prevention, state machine (`PENDING` → `UNDER_REVIEW` → `ACCEPTED`/`REJECTED`/`DISPUTED` → `PAID`) | `DEFAULT_ADMIN_ROLE`, `ESCROW_ROLE`, `DISPUTE_ROLE`          |
| `Reputation.sol`         | Non-transferable researcher points, accepted/paid report counters, severity breakdown, total ETH earned                                         | `DEFAULT_ADMIN_ROLE`, `UPDATER_ROLE`                         |
| `DisputeResolver.sol`    | Escalation from eligible parties, arbitration lifecycle, finalized payout or rejection execution                                                | `DEFAULT_ADMIN_ROLE`, `ARBITRATOR_ROLE`                      |

---

## 2. Key Functions, Events & Access Permissions

### `BountyFactory.sol`

- **Functions**:
  - `authorizeOrganization(address)` / `revokeOrganization(address)` — `GOVERNANCE_ROLE`
  - `createBounty(title, metadataHash, scopeHash, maxRewardWei, deadline)` — `ORGANIZATION_ROLE`, `whenNotPaused`
  - `updateBountyMetadata(bountyId, newMetadataHash, newScopeHash)` — Campaign `organization`
  - `setBountyStatus(bountyId, newStatus)` — Campaign `organization` or `GOVERNANCE_ROLE`
  - `getBounty(bountyId)`, `getOrganizationBounties(org)`, `isBountyActive(bountyId)` — `view`
- **Events**: `OrganizationAuthorized`, `OrganizationRevoked`, `BountyCreated`, `BountyMetadataUpdated`, `BountyStatusUpdated`

### `BountyEscrow.sol`

- **Functions**:
  - `deposit(bountyId)` / `depositExact(bountyId, expectedAmountWei)` — Campaign `organization`, `nonReentrant`, `whenNotPaused`, enforces `minDepositWei`
  - `releaseReward(bountyId, submissionId)` — Campaign `organization`, `nonReentrant`, `whenNotPaused`
  - `releasePartialReward(bountyId, submissionId, partialAmountWei)` — Campaign `organization`, `nonReentrant`, `whenNotPaused`
  - `createMilestonePlan(bountyId, submissionId, milestoneAmounts[])` — Campaign `organization`, locks `availableBalance` into `lockedForMilestones`
  - `releaseMilestone(submissionId, milestoneIndex)` — Campaign `organization` or `DISPUTE_RESOLVER_ROLE`, `nonReentrant`, `whenNotPaused`
  - `releaseDisputePayout(bountyId, submissionId, researcher, amountWei, finalSeverity)` — `DISPUTE_RESOLVER_ROLE`, `nonReentrant`, `whenNotPaused`
  - `refundRemainingBalance(bountyId)` — Campaign `organization` (only when `CANCELLED`, `COMPLETED`, or past `deadline`), `nonReentrant`
- **Events**: `EscrowDeposited`, `RewardReleased`, `MilestonePlanCreated`, `MilestoneReleased`, `EscrowRefunded`, `MinDepositUpdated`

### `SubmissionRegistry.sol`

- **Functions**:
  - `registerSubmission(bountyId, metadataHash, reportHash, claimedSeverity)` — Any researcher except campaign organization, `whenNotPaused`, enforces unique `reportHash`
  - `markUnderReview(submissionId)`, `acceptSubmission(submissionId, confirmedSeverity, agreedRewardWei)`, `rejectSubmission(submissionId)` — Campaign `organization`
  - `recordPayment(submissionId, amountWei)` — `ESCROW_ROLE` (`BountyEscrow` only)
  - `markDisputed(submissionId)`, `resolveDisputeDecision(submissionId, accepted, agreedRewardWei, finalSeverity)` — `DISPUTE_ROLE` (`DisputeResolver` only)
- **Events**: `SubmissionRegistered`, `SubmissionStatusUpdated`, `SubmissionPaymentRecorded`

### `Reputation.sol`

- **Functions**:
  - `recordAcceptedReport(researcher, submissionId, severity)` — `UPDATER_ROLE` (one-time per `submissionId`)
  - `recordRewardEarned(researcher, submissionId, rewardWei)` — `UPDATER_ROLE`
  - `getResearcherStats(researcher)`, `pointsForSeverity(severity)` — `view`
- **Events**: `ReputationPointsAwarded`, `RewardStatsRecorded`

### `DisputeResolver.sol`

- **Functions**:
  - `raiseDispute(submissionId, evidenceHash)` — Submission `researcher` or campaign `organization`
  - `startArbitration(disputeId)` — `ARBITRATOR_ROLE`
  - `resolveDispute(disputeId, awardResearcher, payoutWei, finalSeverity, resolutionHash)` — `ARBITRATOR_ROLE`, `nonReentrant`, `whenNotPaused`
- **Events**: `DisputeRaised`, `DisputeStatusChanged`, `DisputeResolved`

---

## 3. Security Assumptions

1. **Off-Chain Confidentiality**: Zero-day details, PoCs, and scope documents remain off-chain (AES-256-GCM / IPFS). Only SHA-256 / keccak256 hashes are passed on-chain.
2. **Governance & Arbitrator Integrity**: `DEFAULT_ADMIN_ROLE`, `GOVERNANCE_ROLE`, and `ARBITRATOR_ROLE` are assumed to be controlled by a multi-signature wallet (e.g., Gnosis Safe) and/or timelock in production, not a single hot EOA.
3. **Trusted Organization Deposit Ownership**: Only the campaign's `organization` address may deposit into or refund unallocated escrow for that `bountyId`.
4. **Strict Checks-Effects-Interactions (CEI)**: All balance reductions (`availableBalance`, `lockedForMilestones`, `paidRewardWei`, dispute active flags) occur before low-level `.call{value: ...}("")` ETH transfers, backed by `ReentrancyGuard`.

---

## 4. Known Risks & Remaining Audit Requirements

> **Important**: Passing unit and reentrancy tests on a local Hardhat network does **not** certify these contracts as production-secure.

### Known Risks & Edge Cases

1. **Refund vs. Active Dispute Race Condition**: If a campaign's deadline expires while a dispute is `OPEN`, `BountyEscrow.refundRemainingBalance` does not yet query `DisputeResolver.activeDisputeForSubmission` to block refunding unallocated escrow needed to satisfy a pending dispute award. Adding a dispute-lock reservation or checking active disputes before refund is recommended prior to production.
2. **Denial-of-Service via Unbounded Arrays / Griefing**: `organizationBounties`, `bountySubmissions`, and `researcherSubmissions` grow unboundedly on-chain; on-chain enumeration should not be used in gas-constrained loops (off-chain indexing via events should be used for pagination).
3. **Push ETH Payment Risk**: `BountyEscrow` pushes ETH directly to `researcher` or `organization` via `.call`. If a recipient contract intentionally reverts in `receive()` or consumes excessive gas, `releaseReward` / `refundRemainingBalance` will revert (`EthTransferFailed`). A pull-payment withdrawal pattern (`pendingWithdrawals`) can eliminate push-transfer DoS.
4. **Centralized Arbitrator / Governance Power**: A compromised `ARBITRATOR_ROLE` could resolve disputes unfairly up to `maxRewardWei`, and `DEFAULT_ADMIN_ROLE` can pause contracts. Production deployments require multisig custody, timelocks, and decentralized arbitration governance.
5. **Front-Running Report Commitments**: Because `registerSubmission` reveals `reportHash` in the public mempool before inclusion, a sophisticated observer cannot derive plaintext exploit details from the hash alone, _provided_ the off-chain encrypted payload is not leaked simultaneously; however, commit-reveal or private RPC submission reduces metadata correlation.

### Remaining Pre-Mainnet Audit Checklist

- [ ] Independent third-party security audit (manual line-by-line review + formal verification of escrow conservation invariants).
- [ ] Stateful fuzzing & invariant testing (Foundry / Echidna) verifying `address(escrow).balance >= sum(availableBalance) + sum(lockedForMilestones)` across arbitrary call sequences.
- [ ] Slither & Mythril static analysis remediation and gas benchmarking.
- [ ] Migration from push ETH payouts to pull-payment claims if malicious non-receiving recipient contracts must be tolerated.
- [ ] Multisig + Timelock controller setup for all `DEFAULT_ADMIN_ROLE`, `GOVERNANCE_ROLE`, and `ARBITRATOR_ROLE` keys.
