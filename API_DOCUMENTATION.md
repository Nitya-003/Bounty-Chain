# BountyChain REST API Documentation

Base Path: `/api/v1`  
Interactive Swagger UI: `/api/v1/docs`  
OpenAPI 3.0.3 JSON: `/api/v1/openapi.json`

All responses follow the envelope:

```json
{
  "success": true,
  "data": { ... }
}
```

Errors return HTTP `4xx`/`5xx` with `{ "success": false, "error": { "message": "...", "details": ... } }`.

---

## Authentication (`/api/v1/auth`)

| Method  | Path                     | Auth   | Description                                                                        |
| ------- | ------------------------ | ------ | ---------------------------------------------------------------------------------- |
| `POST`  | `/auth/register`         | Public | Register researcher or organization (`bcryptjs` hashed password, returns JWT pair) |
| `POST`  | `/auth/login`            | Public | Authenticate with email/password                                                   |
| `POST`  | `/auth/wallet/challenge` | Public | Generate single-use nonce and EIP-4361 SIWE message                                |
| `POST`  | `/auth/wallet/verify`    | Public | Verify `ethers.verifyMessage` signature, clear nonce, issue JWT pair               |
| `POST`  | `/auth/refresh`          | Public | Rotate refresh token (detects & revokes reused tokens)                             |
| `POST`  | `/auth/logout`           | Bearer | Revoke current refresh token                                                       |
| `GET`   | `/auth/me`               | Bearer | Fetch current user profile                                                         |
| `PATCH` | `/auth/me`               | Bearer | Update handle, bio, specialties, or wallet address                                 |

---

## Key Exchange (`/api/v1/keys`)

| Method | Path                     | Auth   | Description                                                                               |
| ------ | ------------------------ | ------ | ----------------------------------------------------------------------------------------- |
| `POST` | `/keys/register`         | Bearer | Register SPKI `RSA-OAEP` public key PEM + optional wallet-signed key binding              |
| `GET`  | `/keys/bounty/:bountyId` | Public | Retrieve target organization's public key PEM, SHA-256 fingerprint, and binding signature |

---

## Organizations (`/api/v1/organizations`)

| Method  | Path                         | Role                    | Description                                               |
| ------- | ---------------------------- | ----------------------- | --------------------------------------------------------- |
| `POST`  | `/organizations`             | `organization`, `admin` | Create organization profile                               |
| `GET`   | `/organizations/me`          | `organization`, `admin` | Retrieve own organization                                 |
| `PATCH` | `/organizations/me`          | `organization`, `admin` | Update organization details                               |
| `GET`   | `/organizations/dashboard`   | `organization`, `admin` | Retrieve campaign, escrow, submission, and payout metrics |
| `GET`   | `/organizations/bounties`    | `organization`, `admin` | List campaigns owned by organization                      |
| `GET`   | `/organizations/submissions` | `organization`, `admin` | List submission metadata targeting organization           |
| `GET`   | `/organizations/:id`         | Public                  | Retrieve public organization profile                      |

---

## Bounties (`/api/v1/bounties`)

| Method  | Path            | Auth / Role                     | Description                                                                                                                                            |
| ------- | --------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`   | `/bounties`     | Public                          | Search (`q`), filter (`status`, `category`, `difficulty`, `minReward`, `maxReward`), sort (`newest`, `highest`, `popular`), paginate (`page`, `limit`) |
| `GET`   | `/bounties/:id` | Public                          | Retrieve individual bounty campaign                                                                                                                    |
| `POST`  | `/bounties`     | `organization`, `admin`         | Create bounty campaign metadata                                                                                                                        |
| `PATCH` | `/bounties/:id` | Owning `organization` / `admin` | Update eligible bounty fields (`summary`, `scopeAssets`, `outOfScope`, `status`, `deadline`)                                                           |

---

## Encrypted Submissions (`/api/v1/submissions`)

| Method  | Path                                   | Auth / Role                             | Description                                                                                                                                           |
| ------- | -------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`  | `/submissions`                         | `researcher`, `admin`                   | Submit **client-encrypted** `encryptedEnvelope` + `reportHash` + metadata (rejects plaintext fields via `.strict()`)                                  |
| `GET`   | `/submissions/my`                      | Bearer                                  | List metadata for researcher's own submissions                                                                                                        |
| `GET`   | `/submissions/organization`            | `organization`, `admin`                 | List metadata for organization's submissions                                                                                                          |
| `GET`   | `/submissions/:id/encrypted`           | Researcher owner or Org owner           | Retrieve opaque encrypted envelope for client-side decryption (logs `SUBMISSION_ACCESS_GRANTED` / `DENIED`)                                           |
| `GET`   | `/submissions/:id/access-logs`         | Researcher owner, Org owner, or `admin` | Retrieve audit access history for submission                                                                                                          |
| `PATCH` | `/submissions/:id/retention`           | Owning `organization` / `admin`         | Update retention days, archive, or securely purge vault payload                                                                                       |
| `POST`  | `/submissions/retention/purge-expired` | `admin`                                 | Batch-purge expired encrypted vault payloads                                                                                                          |
| `PATCH` | `/submissions/:id/review`              | Owning `organization` / `admin`         | Update review status (`under_review`, `accepted`, `rejected`), set agreed reward, validate percentage milestones (`sum === 100`), update `Reputation` |
| `PATCH` | `/submissions/:id/milestones/:index`   | Owning `organization` / `admin`         | Record milestone payout release & sync `Reward` + `Reputation`                                                                                        |

---

## Rewards, Reputation, Disputes & Notifications

- `GET /api/v1/rewards` (Bearer) — Reward payout history
- `GET /api/v1/rewards/escrow/:bountyId` (Public) — DB & live on-chain `BountyEscrow` balances
- `POST /api/v1/rewards/verify-tx` (Bearer) — Verifies `txHash` directly via RPC `getTransactionReceipt` & contract logs
- `GET /api/v1/rewards/transactions` (Bearer) — Verified transaction history
- `GET /api/v1/reputation/rankings` (Public) — Paginated verified researcher leaderboard
- `GET /api/v1/reputation/:identifier` (Public) — Researcher reputation & rank (syncs from chain when wallet address & contract configured)
- `GET /api/v1/disputes`, `POST /api/v1/disputes`, `PATCH /api/v1/disputes/:id/resolve` (Bearer / `admin`)
- `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read` (Bearer)
- `GET /api/v1/health` (Public) — API, MongoDB, storage, and contract readiness telemetry
