# Contributing to BountyChain

Thank you for contributing to BountyChain! Please follow these guidelines to keep the monorepo clean, well-typed, secure, and thoroughly tested.

## 1. Repository Structure

BountyChain is an npm workspaces monorepo:

- `frontend/` — React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Ethers.js v6
- `backend/` — Node.js, Express 5, TypeScript, MongoDB/Mongoose, Zod, Swagger/OpenAPI
- `blockchain/` — Solidity (`^0.8.24`), Hardhat, OpenZeppelin Contracts, TypeChain

## 2. Getting Started

1. Clone the repository and install all workspace dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` inside each workspace (`frontend/`, `backend/`, `blockchain/`) as needed. Never commit `.env` files or secrets.
3. Run workspace checks before making edits:
   ```bash
   npm run lint
   npm run format:check
   ```

## 3. Coding Standards

- **TypeScript Strictness:** Keep types explicit and avoid `any`. Validate untrusted external/HTTP inputs with **Zod** on the backend.
- **Formatting & Linting:** Run Prettier and ESLint before committing:
  ```bash
  npm run format
  npm run lint
  ```
- **Smart Contract Conventions:**
  - Target Solidity `^0.8.24` and OpenZeppelin access control / `ReentrancyGuard`.
  - Follow checks-effects-interactions, use custom errors, validate inputs, and emit lifecycle events for backend synchronization.
  - Never disable or bypass the mainnet safety guard (`chainId === 1n` check in `blockchain/scripts/deploy.ts`).
- **Confidentiality Rule:** Never log decrypted vulnerability payloads, private keys, or encryption keys, and never store plaintext vulnerability details on-chain or in public endpoints.

## 4. Testing Requirements

All relevant workspace suites and builds must pass before opening a pull request:

```bash
# Smart contract compilation & Hardhat tests
npm --workspace=blockchain run compile
npm --workspace=blockchain run test

# Backend tests & TypeScript build
npm run test:backend
npm --workspace=backend run build

# Frontend tests & Vite production build
npm run test:frontend
npm --workspace=frontend run build
```

## 5. Pull Request Workflow

1. Create a focused feature or fix branch from `main`.
2. Keep changes scoped to the relevant workspace(s) and add or update unit/integration tests for new behavior.
3. Update documentation (`README.md`, `API_DOCUMENTATION.md`, `SMART_CONTRACTS.md`, `ARCHITECTURE.md`, or `PROJECT_STATUS.md`) when interfaces, contracts, or behavior change.
4. Ensure `npm run format:check`, `npm run lint`, all tests, and both production builds succeed with zero errors.
