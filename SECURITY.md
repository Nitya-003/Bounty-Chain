# Security Policy & Architecture

> [!CAUTION]
> **Testnet-Only Software:** BountyChain smart contracts (`Hardhat 31337` and `Sepolia 11155111`) are experimental and have **not** undergone a third-party smart contract security audit. Never deploy these contracts to Ethereum Mainnet or deposit real funds.

## 1. Confidential Vulnerability Reporting (E2EE)

Vulnerability reports contain sensitive exploit details that must never appear in plaintext on-chain, in public API responses, in application logs, or in public IPFS metadata.

- **Client-Side Authenticated Encryption:** Reports are encrypted in the browser using **AES-256-GCM** before leaving the researcher's device.
- **Hybrid Key Exchange & Key Vault:** Content encryption keys (CEKs) are wrapped per authorized recipient using **RSA-OAEP-SHA256**, and researcher private key material is protected with a **PBKDF2**-derived key vault. No hardcoded secrets or shared global encryption key are used.
- **Off-Chain Encrypted Storage:** Ciphertext envelopes are written to the backend encrypted vault (`VAULT_STORAGE_DIR`) and optionally pinned as encrypted payloads to IPFS (`IPFS_API_URL` / `PINATA_JWT`).
- **On-Chain & Database Separation:** MongoDB stores only non-sensitive metadata and storage/cryptographic references; on-chain contracts store only content hashes/references and workflow state.
- **Key Management Details & Limitations:** See [SECURITY_KEY_MANAGEMENT.md](./SECURITY_KEY_MANAGEMENT.md) for the complete cryptographic key lifecycle, access control enforcement, and documented limitations.

## 2. Backend & API Security Controls

The Express 5 + TypeScript backend enforces defense-in-depth across `/api/v1`:

- **Authentication:**
  - Passwords hashed with `bcryptjs`.
  - Wallet sign-in uses a nonce-based SIWE-compatible signature verification flow to prevent signature replay.
  - Short-lived JWT access tokens paired with rotating refresh tokens (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`).
- **Authorization & Integrity:**
  - Strict Role-Based Access Control (RBAC) separating researchers, organizations, reviewers, and arbitrators.
  - Backend RPC verification of blockchain receipts and contract events before synchronizing state to MongoDB—frontend-submitted transaction statuses are never trusted directly.
- **HTTP & Input Hardening:**
  - `helmet` security headers and strict `CORS_ORIGIN` allowlisting.
  - Request rate limiting across authentication and API endpoints.
  - Schema validation via **Zod**, request sanitization, file upload validation, centralized error handling, and audit/access logging.

## 3. Smart Contract Security & Audit Status

The smart contract suite (`BountyFactory.sol`, `BountyEscrow.sol`, `SubmissionRegistry.sol`, `Reputation.sol`, `DisputeResolver.sol`, pragma `^0.8.24`) implements:

- **Access Control:** OpenZeppelin role-based permissions restricting campaign creation, registry status transitions, reputation updates, escrow payouts, and arbitration decisions.
- **Reentrancy & Accounting Safety:** OpenZeppelin `ReentrancyGuard`, checks-effects-interactions ordering, custom errors, input validation, milestone percentage validation, and duplicate payout/scoring prevention.
- **Mainnet Guardrail:** `blockchain/scripts/deploy.ts` explicitly aborts if `chainId === 1n` (`"Refusing to deploy experimental contracts to Ethereum Mainnet."`).
- **Architecture & Known Risks:** Refer to [SMART_CONTRACTS.md](./SMART_CONTRACTS.md) and [blockchain/ARCHITECTURE.md](./blockchain/ARCHITECTURE.md) for contract invariants and remaining audit requirements. Automated Hardhat unit tests are not a substitute for an independent external audit.

## 4. Secrets & Environment Hygiene

- Never commit `.env` files, private keys, seed phrases, `PINATA_JWT`, or database credentials (`.gitignore` excludes `.env`, `backend/storage/`, and `blockchain/deployments/`).
- Use `.env.example` templates (`frontend/.env.example`, `backend/.env.example`, `blockchain/.env.example`) as references only.
- Use a dedicated testnet-only deployment wallet (`DEPLOYER_PRIVATE_KEY`) funded solely with Sepolia test ETH.

## 5. Reporting a Security Vulnerability

If you discover a security issue in BountyChain:

1. **Do not** open a public GitHub issue with exploit details, working payloads, or exposed credentials.
2. Prepare a clear report describing the affected component (`frontend`, `backend`, or `blockchain`), reproduction steps, potential impact, and suggested remediation.
3. Contact the repository maintainers privately via the security contact channel listed in the project repository before any public disclosure.
