# BountyChain Deployment Guide

> [!IMPORTANT]
> BountyChain is configured strictly for **local Hardhat (`31337`)** and **Ethereum Sepolia testnet (`11155111`)**. Do not deploy experimental contracts to Ethereum Mainnet (`deploy.ts` refuses `chainId === 1n`).

## 1. Prerequisites

- **Node.js** `>= 20` (verified on `v24.18.0`) and **npm** `>= 10` (verified on `11.16.0`)
- **MetaMask** browser extension configured for Hardhat Local (`31337`) or Sepolia (`11155111`)
- **MongoDB** (`mongod` local instance or MongoDB Atlas connection string)
- **Ethereum Sepolia Credentials** (for testnet deployment):
  - Sepolia RPC endpoint (`SEPOLIA_RPC_URL`)
  - Dedicated testnet deployer wallet (`DEPLOYER_PRIVATE_KEY`) funded with Sepolia ETH
  - Etherscan API key (`ETHERSCAN_API_KEY`) for contract source verification
- **IPFS Pinning (optional for local dev, recommended for testnet/staging):** Pinata JWT (`PINATA_JWT`) or local IPFS node (`IPFS_API_URL`)

Install all workspace dependencies from the repository root:

```bash
npm install
```

---

## 2. Local Development Stack (Hardhat + Express + React)

### Step A — Start Local Blockchain & Deploy Contracts

1. Start a persistent local Hardhat node in terminal 1:
   ```bash
   npm run dev:chain
   ```
2. Compile and deploy the 5 contracts (`BountyFactory`, `BountyEscrow`, `SubmissionRegistry`, `Reputation`, `DisputeResolver`) to `localhost`:
   ```bash
   npm --workspace=blockchain run compile
   npm --workspace=blockchain run deploy:local
   ```
   `deploy.ts` writes a manifest to `blockchain/deployments/31337.json` and prints ready-to-paste address blocks for `backend/.env` and `frontend/.env`.

### Step B — Configure Environment Files

Copy each `.env.example` to `.env` (never commit `.env` files):

1. **`backend/.env`** (from `backend/.env.example`):
   - `NODE_ENV=development`
   - `PORT=4000`
   - `CORS_ORIGIN=http://localhost:5173`
   - `MONGODB_URI=mongodb://127.0.0.1:27017/bountychain`
   - `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (strong random secrets)
   - `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`
   - `VAULT_STORAGE_DIR` (encrypted report storage directory)
   - `IPFS_API_URL`, `IPFS_GATEWAY_URL`, `PINATA_JWT`
   - `CHAIN_RPC_URL=http://127.0.0.1:8545`
   - `CHAIN_ID=31337`
   - Contract addresses printed by `deploy:local`: `BOUNTY_FACTORY_ADDRESS`, `BOUNTY_ESCROW_ADDRESS`, `SUBMISSION_REGISTRY_ADDRESS`, `REPUTATION_CONTRACT_ADDRESS`, `DISPUTE_RESOLVER_ADDRESS`

2. **`frontend/.env`** (from `frontend/.env.example`):
   - `VITE_API_BASE_URL=http://localhost:4000/api/v1`
   - `VITE_TARGET_CHAIN_ID=31337`
   - Contract addresses printed by `deploy:local`: `VITE_BOUNTY_FACTORY_ADDRESS`, `VITE_BOUNTY_ESCROW_ADDRESS`, `VITE_SUBMISSION_REGISTRY_ADDRESS`, `VITE_REPUTATION_CONTRACT_ADDRESS`, `VITE_DISPUTE_RESOLVER_ADDRESS`

### Step C — Run Backend & Frontend

```bash
# Terminal 2: Express API + Mongoose + Blockchain event sync
npm run dev:backend

# Terminal 3: Vite React frontend
npm run dev:frontend
```

Optional contract smoke interaction on the local node:

```bash
npm --workspace=blockchain run interact:local
```

---

## 3. Ethereum Sepolia Testnet Deployment

### Step A — Configure `blockchain/.env`

Create `blockchain/.env` from `blockchain/.env.example` using a **dedicated testnet-only wallet**:

```dotenv
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/<your-key>
DEPLOYER_PRIVATE_KEY=0x<dedicated-sepolia-wallet-private-key>
ETHERSCAN_API_KEY=<your-etherscan-api-key>
```

### Step B — Deploy & Verify Contracts on Sepolia

```bash
npm --workspace=blockchain run compile
npm --workspace=blockchain run deploy:sepolia
```

`blockchain/scripts/deploy.ts` performs:

1. Mainnet safety check (`chainId === 1n` throws immediately).
2. Deploys all 5 contracts and wires cross-contract roles.
3. Writes `blockchain/deployments/11155111.json` (ignored by git).
4. Prints the exact `backend/.env` and `frontend/.env` address variables.
5. Automatically runs `@nomicfoundation/hardhat-verify` (`verify:verify`) when `ETHERSCAN_API_KEY` is present.

To re-run verification independently from the saved manifest:

```bash
npm --workspace=blockchain run verify:sepolia
```

---

## 4. Production Backend & Frontend Build

### Backend (`backend/`)

1. Point `MONGODB_URI` to your production MongoDB / Atlas cluster.
2. Set `NODE_ENV=production`, `CHAIN_ID=11155111`, `CHAIN_RPC_URL` to your Sepolia RPC URL, and update all 5 contract addresses from `blockchain/deployments/11155111.json`.
3. Configure `CORS_ORIGIN` to your deployed frontend origin and set `PINATA_JWT` (or `IPFS_API_URL`) for encrypted payload pinning.
4. Build and start:
   ```bash
   npm --workspace=backend run build
   node backend/dist/index.js
   ```

### Frontend (`frontend/`)

1. Update `frontend/.env` with production API URL (`VITE_API_BASE_URL`), `VITE_TARGET_CHAIN_ID=11155111`, and the 5 Sepolia contract addresses (`VITE_*_ADDRESS`).
2. Build the optimized production bundle (`sourcemap: false`, split vendor chunks configured in `frontend/vite.config.ts`):
   ```bash
   npm --workspace=frontend run build
   ```
3. Deploy `frontend/dist/` to your static host (e.g., Vercel). `frontend/vercel.json` is preconfigured with SPA fallback rewrites (`/(.*) -> /index.html`).

---

## 5. Sepolia End-to-End Verification Checklist

Once live credentials and hosting are provisioned, verify the complete workflow on Sepolia:

1. Connect MetaMask on Sepolia (`11155111`) and complete SIWE wallet sign-in; confirm the header displays the `TESTNET ONLY` indicator.
2. As an Organization, create a bounty campaign and deposit Sepolia test ETH into `BountyEscrow`.
3. Confirm backend event synchronization persists the bounty and verified transaction hash in MongoDB.
4. As a Researcher, submit a client-side AES-256-GCM encrypted vulnerability report; confirm ciphertext pinning/vault storage and verify public endpoints omit plaintext content.
5. As the Organization reviewer, decrypt the report, approve milestones (`Reputation` updates on-chain: `+10/+25/+50/+100`), and release escrow payouts.
6. Verify the Researcher Leaderboard reflects the updated verified on-chain reputation and rewards.
