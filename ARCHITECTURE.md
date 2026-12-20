# BountyChain System Architecture

## 1. High-Level Topology

BountyChain uses a decoupled three-tier Web3 architecture separating **public blockchain settlement** from **confidential off-chain disclosure storage**:

```text
+-----------------------------------------------------------------------+
|                         CLIENT (React 19 + Vite)                      |
|  - MetaMask / EIP-1193 Signer (Ethers.js v6)                          |
|  - Client-Side WebCrypto Hybrid E2EE (AES-256-GCM + RSA-OAEP-SHA256)  |
|  - Passphrase-Protected Local Key Vault (PBKDF2-SHA256, 210k iters)   |
+-------------------+-----------------------------------+---------------+
                    | HTTPS / REST + Bearer JWT         | JSON-RPC (MetaMask)
                    v                                   v
+---------------------------------------+   +---------------------------+
|     BACKEND API (Express 5 + TS)      |   |  EVM NETWORK (31337/11155111)
|  - Auth (bcrypt + SIWE + JWT)         |   |  - BountyFactory.sol      |
|  - RBAC, Zod, Rate Limit, Sanitize    |   |  - BountyEscrow.sol       |
|  - Ethers.js RPC Receipt Verifier     |   |  - SubmissionRegistry.sol |
|  - Vault Storage (0700/0600)          |   |  - Reputation.sol         |
+---------+-------------------+---------+   |  - DisputeResolver.sol    |
          |                   |             +-------------+-------------+
          v                   v                           ^
+-------------------+ +---------------+                   |
|     MongoDB       | |  IPFS Node /  |                   |
| (Metadata, Audit, | | Pinata (Opaque|   Event Sync &    |
|  Reputation, Tx)  | |  Ciphertext)  |   Receipt Verify  |
+-------------------+ +---------------+-------------------+
```

---

## 2. Core Data Flows

### A. Wallet Authentication (SIWE)

1. Client requests a nonce challenge (`POST /api/v1/auth/wallet/challenge`) with `{ walletAddress, chainId, domain }`.
2. Backend generates a 128-bit single-use nonce, constructs an EIP-4361 SIWE message, and persists it on `User`.
3. Client signs the message via MetaMask `personal_sign`.
4. Backend verifies signature (`ethers.verifyMessage`), clears the nonce immediately to prevent replay, and returns short-lived JWT access + rotating SHA-256-hashed refresh tokens.

### B. Bounty Creation & Escrow Funding

1. Organization authorizes/creates a campaign on `BountyFactory.createBounty(title, metadataHash, scopeHash, maxRewardWei, deadline)` and deposits ETH via `BountyEscrow.deposit(bountyId)`.
2. Frontend `TransactionProvider` tracks `awaiting_signature` → `pending` (`txHash`) → `success` (`blockNumber`).
3. Backend `POST /api/v1/bounties` indexes non-sensitive metadata and `POST /api/v1/rewards/verify-tx` verifies receipts and logs directly from the RPC provider.

### C. End-to-End Encrypted Vulnerability Submission

1. Researcher fetches the organization's registered SPKI public key (`GET /api/v1/keys/bounty/:bountyId`).
2. Browser validates attachments (`<= 5 MB`, MIME/extension allowlist, PE/ELF binary header rejection) and seals all 9 report fields with a fresh 256-bit `AES-256-GCM` DEK + AAD (`{ bountyId, researcherAddress, protocol }`).
3. The DEK is wrapped twice using `RSA-OAEP-SHA256` (once for the organization, once for the researcher).
4. Researcher commits `reportHash` and `metadataHash` on-chain (`SubmissionRegistry.registerSubmission`).
5. Browser uploads **only** the sealed envelope and safe metadata to `POST /api/v1/submissions`. The backend persists the opaque envelope in `VAULT_STORAGE_DIR` (and optionally pins it anonymously to IPFS) while MongoDB stores only references and retention metadata.

### D. Milestone Payouts & Verified Reputation

1. Organization reviews the decrypted report client-side (`GET /api/v1/submissions/:id/encrypted` + local `KeyVault`).
2. Organization accepts the submission (`SubmissionRegistry.acceptSubmission`) and optionally locks a percentage milestone split (`BountyEscrow.createMilestonePlanByPercentages`, e.g., `20% / 30% / 50%`).
3. As milestones are released (`BountyEscrow.releaseMilestone`), `BountyEscrow` transfers ETH via CEI + `ReentrancyGuard`, `SubmissionRegistry` records partial/full payment, and `Reputation` awards severity points (`10 / 25 / 50 / 100`) and increments `completedMilestones`.
4. Backend event listeners and `verifyAndSyncTransaction` reconcile `Reward`, `Reputation`, `Submission`, and `Transaction` documents in MongoDB.
