# BountyChain Key Management Model & Security Limitations

## 1. Architectural Principle

BountyChain enforces **zero plaintext vulnerability storage on the server, database, IPFS, or blockchain**. There is **no shared global encryption key** anywhere in the environment or codebase.

Instead, every vulnerability report uses **Hybrid Envelope Encryption** performed **client-side in the browser** via the Web Crypto API (`window.crypto.subtle`) prior to upload:

1. **Per-Report Ephemeral Data Encryption Key (DEK)**:
   - A fresh cryptographically random 256-bit `AES-256-GCM` key and 96-bit random IV are generated per submission.
   - All sensitive report fields (`title`, `category`, `severity`, `affectedAsset`, `description`, `reproductionSteps`, `impact`, `remediation`, and base64-encoded validated `attachments`) are encrypted together under `AES-256-GCM`.
   - GCM **Additional Authenticated Data (AAD)** binds `{ bountyId, researcherAddress, protocol: "bountychain-e2ee-v1" }` to the ciphertext so an encrypted envelope cannot be transplanted across bounties or accounts.
   - Raw `DEK` bytes are zeroized immediately after wrapping.

2. **Asymmetric Key Wrapping (`RSA-OAEP-SHA256`, 2048-bit)**:
   - Each **Organization** and **Researcher** generates an asymmetric `RSA-OAEP` keypair locally in their browser.
   - The per-report `DEK` is wrapped separately for:
     - `wrappedKeys.organization` (Organization's registered public key)
     - `wrappedKeys.researcher` (Researcher's registered public key)
   - Only authorized recipients possessing the matching RSA-OAEP private key can unwrap the `DEK` and decrypt the payload.

3. **Authenticated Key Exchange (`/api/v1/keys`)**:
   - Users register only their SPKI public key (`publicKeyPem`) and its SHA-256 fingerprint (`encryptionKeyFingerprint`).
   - When a Web3 wallet is connected, the user signs an explicit key-binding attestation (`Bind BountyChain RSA-OAEP Public Key / Fingerprint / Wallet`) verified server-side via `ethers.verifyMessage`.
   - This prevents silent server-side public key substitution without invalidating the organization's wallet signature.

---

## 2. Private Key Protection & Storage Lifecycle

- **Browser Key Vault (`KeyVaultProvider`)**:
  - Private keys are wrapped locally under a user-chosen passphrase (`PBKDF2-SHA256`, 210,000 iterations, random 16-byte salt, `AES-256-GCM`) before persistence in `localStorage` or downloadable `.json` backup.
  - Unlocked runtime `CryptoKey` instances are imported as **non-extractable** (`extractable = false`) and exist only in volatile React memory during the active session.
  - Private keys are **never** transmitted to the backend or stored in MongoDB.

- **Off-Chain Vault & IPFS**:
  - MongoDB (`Submission` collection) stores **only** non-sensitive metadata and cryptographic references (`reportHash`, `metadataHash`, `encryptedEnvelopeHash`, `vaultObjectKey`, `ipfsCid`, recipient key fingerprints, status, milestones, and retention policy).
  - The opaque encrypted envelope is stored in the access-controlled vault directory (`VAULT_STORAGE_DIR`) with `0700`/`0600` permissions and optional anonymous Pinata/Kubo IPFS pinning (`bountychain-sealed-<shortHash>`).
  - **On-Chain**: Only `reportHash` and `metadataHash` (`bytes32`) are committed to `SubmissionRegistry.sol`.

- **Access Control, Audit Logging & Retention**:
  - `GET /api/v1/submissions/:id/encrypted` enforces strict RBAC (only the submitting `researcherUserId` or owning `organizationUserId`).
  - Both granted and denied access attempts (`SUBMISSION_ACCESS_GRANTED` / `SUBMISSION_ACCESS_DENIED`) are recorded in `AuditLog`.
  - Reports carry a configurable `retentionPolicy` (`retentionDays`, `expiresAt`, `lifecycleState`: `active_encrypted` → `archived_encrypted` → `purged`). Purging overwrites the encrypted vault file with random bytes prior to unlinking.

---

## 3. Explicit Limitations & Threat Model Gaps

1. **Client / Browser Compromise (XSS)**:
   - Because encryption and decryption occur inside the browser, a Cross-Site Scripting (XSS) vulnerability or malicious browser extension running in the same origin could intercept plaintext before encryption, read unlocked reports from DOM/memory, or capture passphrases. Strict CSP headers, dependency hygiene, and hardware/isolated review environments remain essential.
2. **Unrecoverable Private Key Loss**:
   - Because the server never stores private keys or escrowed recovery keys, if an organization or researcher loses both their browser key backup and passphrase, previously encrypted reports cannot be decrypted (by design). Organizations should export encrypted key backups to offline HSM/secret storage.
3. **Key Binding Verification Enforcement in Client**:
   - While the backend verifies and stores `walletSignature` on `POST /api/v1/keys/register` and returns `bindingSignature` on `GET /api/v1/keys/bounty/:bountyId`, the frontend submission flow should additionally verify `ethers.verifyMessage(expectedBindingMsg, bindingSignature) === bounty.organizationAddress` client-side before encrypting if a fully untrusted API server threat model is assumed.
4. **Dispute Arbitrator Access**:
   - Currently `wrappedKeys` wraps only for `organization` and `researcher`. If a confidential report must be reviewed by a third-party `DisputeResolver` arbitrator, either the researcher/organization must re-wrap the DEK for an arbitrator's public key upon escalation or supply decrypted evidence separately.
5. **IPFS Immutability vs. Retention Purge**:
   - Local vault files can be overwritten and purged (`lifecycleState: 'purged'`), whereas anything pinned to public IPFS gateways cannot be guaranteed globally deleted once replicated by external IPFS peers (though it remains encrypted under AES-256-GCM + RSA-OAEP).
6. **Metadata Side Channels**:
   - Non-sensitive metadata (`category`, `severity`, `attachmentsCount`, submission timestamp, and ciphertext byte size) is visible to authenticated API queries and traffic analysis.
