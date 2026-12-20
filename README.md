# BountyChain

**Decentralized Cybersecurity Bug Bounty Platform with Smart Contract Escrow, End-to-End Encrypted Disclosures, and On-Chain Researcher Reputation.**

> **Testnet Notice**: BountyChain is configured exclusively for **local Hardhat (`31337`)** and **Ethereum Sepolia (`11155111`)** testnets. Deployment scripts explicitly refuse Ethereum Mainnet (`chainId === 1`), and experimental contracts have not undergone an external third-party security audit.

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Problem Statement](#problem-statement)
3. [Proposed Solution](#proposed-solution)
4. [Features](#features)
5. [Technology Stack](#technology-stack)
6. [Architecture](#architecture)
7. [Folder Structure](#folder-structure)
8. [Screenshots](#screenshots)
9. [Smart Contract Explanation](#smart-contract-explanation)
10. [API Setup](#api-setup)
11. [Local Installation](#local-installation)
12. [Environment Configuration](#environment-configuration)
13. [Running Instructions](#running-instructions)
14. [Test Commands](#test-commands)
15. [Sepolia Deployment Instructions](#sepolia-deployment-instructions)
16. [Future Improvements](#future-improvements)

---

## Project Overview

BountyChain connects security-conscious organizations with ethical hackers and vulnerability researchers. Organizations lock ETH reward pools into audited-pattern Solidity escrow contracts, while researchers submit client-side encrypted vulnerability disclosures backed by cryptographic hashes on Ethereum—unlocking verifiable payouts and non-transferable on-chain reputation.

---

## Problem Statement

Traditional bug bounty ecosystems suffer from three structural trust gaps:

1. **Opaque Reward Custody**: Researchers often invest weeks auditing a target without cryptographic proof that bounty funds are locked or payable.
2. **Confidentiality vs. Transparency Conflict**: Public blockchains cannot store vulnerability reports in plaintext without exposing live zero-days, yet centralized databases alone lack tamper-proof submission timestamps.
3. **Siloed Reputation & Slow Payouts**: Researcher reputation is trapped inside proprietary platforms, and cross-border payouts incur delays and intermediary fees.

---

## Proposed Solution

BountyChain separates **public financial & integrity guarantees** from **confidential vulnerability data**:

- **On-Chain**: `BountyFactory`, `BountyEscrow`, `SubmissionRegistry`, `Reputation`, and `DisputeResolver` enforce escrow deposits, milestone splits (`20% / 30% / 50%`), duplicate-hash protection, dispute arbitration, and ETH settlement.
- **Client-Side E2EE**: Reports and attachments are encrypted in the browser using a per-report `AES-256-GCM` Data Encryption Key (DEK) wrapped separately via `RSA-OAEP-SHA256` for the organization and researcher—with zero global encryption keys.
- **Off-Chain API & Vault**: An independent Express 5 + MongoDB REST API manages authentication (JWT + EIP-4361 SIWE), access-controlled vault storage, optional IPFS pinning, audit logging, and RPC receipt verification.

---

## Features

- **Organization Portal**: Create bounty campaigns, fund ETH escrow, inspect live contract balances, divide payouts into percentage milestones, triage reports, and reclaim unspent escrow upon cancellation.
- **Researcher Workspace**: Browse/filter marketplace bounties, encrypt 9-field vulnerability reports + validated attachments client-side, track milestone payouts, view on-chain earnings & rank tiers, and escalate disputes.
- **Authentication & Web3**: Email/password (`bcryptjs`) + nonce-based Sign-In with Ethereum (SIWE) wallet authentication, rotating refresh tokens, and MetaMask network switching.
- **Reputation & Leaderboard**: Deterministic scoring (`Low +10`, `Medium +25`, `High +50`, `Critical +100`), rejected-report tracking, completed milestone counters, achievement badges, and duplicate-scoring prevention.
- **Security & Observability**: Helmet, CORS, rate limiting, NoSQL operator sanitization, Zod validation, Swagger/OpenAPI docs (`/api/v1/docs`), and access audit logs.

---

## Technology Stack

| Layer                | Technologies                                                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend**         | React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide React, Ethers.js v6                                              |
| **Backend**          | Node.js, Express 5, TypeScript, MongoDB, Mongoose, Zod, `bcryptjs`, `jsonwebtoken`, `multer` v2, `swagger-ui-express`               |
| **Blockchain**       | Solidity `^0.8.24` (`0.8.28`), Hardhat, OpenZeppelin Contracts v5, TypeChain, Mocha/Chai, Ethers.js v6                              |
| **Crypto & Storage** | Web Crypto API + Node `crypto` (`AES-256-GCM`, `RSA-OAEP-SHA256`, `PBKDF2`), Access-Controlled Vault, IPFS (Pinata / Kubo), MongoDB |
| **Tooling**          | npm workspaces, ESLint v9, Prettier, Vitest, Supertest                                                                              |

---

## Architecture

See [ARCHITECTURE.md](file:///e:/Bounty-Chain/ARCHITECTURE.md) for full component diagrams and data flows:

```text
Browser (React 19 + WebCrypto + MetaMask)
   │
   ├──► [Client-Side E2EE] AES-256-GCM (per-report DEK) + RSA-OAEP-256 key wrap
   │         ├──► Express 5 REST API (/api/v1) ──► MongoDB (metadata, audit logs, reputation)
   │         │                                 ──► Access-Controlled Vault & Optional IPFS
   │         └──► RPC Receipt & Event Sync (Ethers.js)
   │
   └──► [Ethereum / Hardhat / Sepolia]
             ├── BountyFactory.sol
             ├── BountyEscrow.sol
             ├── SubmissionRegistry.sol
             ├── Reputation.sol
             └── DisputeResolver.sol
```

---

## Folder Structure

```text
bountychain/
├── frontend/                   # React 19 + Vite + Tailwind CSS v4 Web3 client
│   ├── src/components/         # Reusable UI, charts, cyber illustrations, modals
│   ├── src/context/            # AuthProvider, WalletProvider, KeyVaultProvider, TransactionProvider, DataProvider, ToastProvider
│   ├── src/pages/              # Landing, Auth, Marketplace, Dashboards, Create Bounty, Submissions, Leaderboard, Settings, Docs/FAQ
│   └── src/services/           # Typed API client, Ethers contract wrappers, WebCrypto hybrid E2EE engine
├── backend/                    # Express 5 + TypeScript + MongoDB REST API
│   ├── src/config/             # Zod env validation & canonical contract ABIs
│   ├── src/controllers/        # Auth, Keys, Organizations, Bounties, Submissions, Rewards, Reputation, Disputes
│   ├── src/middleware/         # JWT auth, RBAC, Zod validation, rate limiting, sanitization, upload validation
│   ├── src/models/             # 10 Mongoose schemas (User, Organization, Bounty, Submission, Reward, Reputation, Dispute, Notification, Transaction, AuditLog)
│   └── src/services/           # Hybrid crypto, vault storage, IPFS, Ethers RPC verification, audit & reputation services
├── blockchain/                 # Hardhat + Solidity ^0.8.24 + OpenZeppelin v5
│   ├── contracts/              # BountyFactory, BountyEscrow, SubmissionRegistry, Reputation, DisputeResolver
│   ├── scripts/                # deploy.ts, verify-sepolia.ts, interact.ts
│   └── test/                   # Hardhat unit & reentrancy attack test suite
├── docs/screenshots/           # Captured UI screenshots
├── ARCHITECTURE.md
├── SMART_CONTRACTS.md
├── API_DOCUMENTATION.md
├── SECURITY.md
├── SECURITY_KEY_MANAGEMENT.md
├── DEPLOYMENT.md
├── CONTRIBUTING.md
└── PROJECT_STATUS.md
```

---

## Screenshots

### Landing & Protocol Overview

![BountyChain Landing Page](docs/screenshots/landing.png)

### Bounty Marketplace

![BountyChain Marketplace](docs/screenshots/marketplace.png)

### Researcher Leaderboard

![BountyChain Researcher Leaderboard](docs/screenshots/leaderboard.png)

---

## Smart Contract Explanation

1. **`BountyFactory.sol`**: Authorizes organizations (`ORGANIZATION_ROLE`), registers campaign `metadataHash` and `scopeHash` commitments, and enforces campaign status transitions.
2. **`BountyEscrow.sol`**: Holds ETH per `bountyId`, supports `deposit` / `depositExact`, full payouts, partial payouts, percentage-validated milestone locking (`createMilestonePlanByPercentages`), dispute payouts, and `ReentrancyGuard`-protected refunds.
3. **`SubmissionRegistry.sol`**: Registers unique `reportHash` digests and enforces strict submission transitions (`PENDING` → `UNDER_REVIEW` → `ACCEPTED` / `REJECTED` / `DISPUTED` → `PAID`).
4. **`Reputation.sol`**: Tracks researcher points (`+10` Low, `+25` Medium, `+50` High, `+100` Critical), accepted/rejected counts, completed milestones, total ETH earned, and rank tiers while preventing duplicate scoring.
5. **`DisputeResolver.sol`**: Enables participating parties to escalate eligible submissions to `ARBITRATOR_ROLE` review and executes finalized escrow payouts or rejections.

Detailed specifications: [SMART_CONTRACTS.md](file:///e:/Bounty-Chain/SMART_CONTRACTS.md) and [blockchain/ARCHITECTURE.md](file:///e:/Bounty-Chain/blockchain/ARCHITECTURE.md).

---

## API Setup

- Base URL: `http://localhost:4000/api/v1`
- Interactive Swagger UI: `http://localhost:4000/api/v1/docs`
- OpenAPI 3.0.3 JSON: `http://localhost:4000/api/v1/openapi.json`
- Full endpoint reference: [API_DOCUMENTATION.md](file:///e:/Bounty-Chain/API_DOCUMENTATION.md).

---

## Local Installation

```bash
git clone <your-repo-url> bountychain
cd bountychain
npm install
```

Prerequisites: Node.js `>= 20` (tested on `v24.18.0`), MongoDB (`mongod` or Atlas URI), and MetaMask browser extension.

---

## Environment Configuration

Copy each `.env.example` to `.env` (never commit `.env` files):

- `blockchain/.env.example` → `blockchain/.env` (`SEPOLIA_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, `ETHERSCAN_API_KEY`)
- `backend/.env.example` → `backend/.env` (`MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `VAULT_STORAGE_DIR`, `CHAIN_RPC_URL`, contract addresses, optional `PINATA_JWT` / `IPFS_API_URL`)
- `frontend/.env.example` → `frontend/.env` (`VITE_API_BASE_URL`, `VITE_TARGET_CHAIN_ID`, and deployed `VITE_*_ADDRESS` values)

---

## Running Instructions

```bash
# Terminal 1: Start local Hardhat EVM node (http://127.0.0.1:8545)
npm run dev:chain

# Terminal 2: Deploy contracts locally & copy printed addresses to backend/.env and frontend/.env
npm --workspace=blockchain run deploy:local

# Terminal 3: Start Express + MongoDB REST API (http://localhost:4000)
npm run dev:backend

# Terminal 4: Start Vite React 19 frontend (http://localhost:5173)
npm run dev:frontend
```

---

## Test Commands

```bash
# Run all workspace tests (Hardhat + Backend Vitest + Frontend Vitest)
npm test

# Run individual suites
npm run test:blockchain
npm run test:backend
npm run test:frontend

# Lint, format check, and production build
npm run lint
npm run format:check
npm run build
```

---

## Sepolia Deployment Instructions

See the step-by-step guide in [DEPLOYMENT.md](file:///e:/Bounty-Chain/DEPLOYMENT.md):

1. Fund a **dedicated testnet-only** deployer wallet with Sepolia ETH.
2. Configure `SEPOLIA_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, and `ETHERSCAN_API_KEY` in `blockchain/.env`.
3. Deploy and auto-verify on Sepolia:
   ```bash
   npm --workspace=blockchain run deploy:sepolia
   ```
4. Copy the emitted contract addresses into `backend/.env` and `frontend/.env` (and configure MongoDB Atlas + Pinata JWT + production JWT secrets).
5. Build production bundles (`npm run build`) and validate live workflows against Sepolia.

---

## Future Improvements

- Independent third-party smart contract audit and Foundry/Echidna invariant fuzzing.
- Transition from push ETH payouts to pull-payment escrow claims (`pendingWithdrawals`) to eliminate recipient revert DoS.
- Multi-party re-wrapping of report DEKs for decentralized dispute arbitrators (`DisputeResolver`).
- Client-side verification of organization key-binding wallet signatures before sealing reports.
- Decentralized subgraph / WebSocket indexer for historical event replay.
