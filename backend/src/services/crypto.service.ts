import crypto from 'node:crypto';
import { ApiError } from '../utils/ApiError';

export interface HybridEncryptedEnvelope {
  version: 'bountychain-e2ee-v1';
  cipher: 'AES-256-GCM';
  keyWrapAlgorithm: 'RSA-OAEP-SHA256';
  iv: string; // base64 12 bytes
  aad: string; // base64 UTF-8 JSON binding context
  ciphertextWithTag: string; // base64 (ciphertext || 16-byte GCM authTag)
  wrappedKeys: {
    organization: string; // base64 RSA-OAEP wrapped 32-byte DEK
    researcher: string; // base64 RSA-OAEP wrapped 32-byte DEK
  };
  recipientFingerprints: {
    organization: string;
    researcher: string;
  };
}

export function computePublicKeyFingerprint(publicKeyPem: string): string {
  const der = crypto.createPublicKey(publicKeyPem).export({ type: 'spki', format: 'der' });
  return crypto.createHash('sha256').update(der).digest('hex');
}

export function generateRsaOaepKeyPair(): {
  publicKeyPem: string;
  privateKeyPem: string;
  fingerprint: string;
} {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  return {
    publicKeyPem: publicKey,
    privateKeyPem: privateKey,
    fingerprint: computePublicKeyFingerprint(publicKey),
  };
}

/**
 * Seals a confidential report using a fresh per-report 256-bit AES-GCM Data Encryption Key (DEK),
 * then wraps that DEK independently for the organization and researcher public keys.
 * Zero global or shared static keys are used.
 */
export function sealReportWithEnvelopeEncryption(params: {
  plaintextJson: string;
  aadContext: Record<string, string>;
  organizationPublicKeyPem: string;
  researcherPublicKeyPem: string;
}): HybridEncryptedEnvelope {
  const dek = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const aadBuffer = Buffer.from(JSON.stringify(params.aadContext), 'utf8');

  const cipher = crypto.createCipheriv('aes-256-gcm', dek, iv);
  cipher.setAAD(aadBuffer);

  const encrypted = Buffer.concat([cipher.update(params.plaintextJson, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const ciphertextWithTag = Buffer.concat([encrypted, authTag]);

  const wrappedOrg = crypto.publicEncrypt(
    {
      key: params.organizationPublicKeyPem,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    dek,
  );

  const wrappedResearcher = crypto.publicEncrypt(
    {
      key: params.researcherPublicKeyPem,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    dek,
  );

  // Zero ephemeral DEK buffer immediately after wrapping
  dek.fill(0);

  return {
    version: 'bountychain-e2ee-v1',
    cipher: 'AES-256-GCM',
    keyWrapAlgorithm: 'RSA-OAEP-SHA256',
    iv: iv.toString('base64'),
    aad: aadBuffer.toString('base64'),
    ciphertextWithTag: ciphertextWithTag.toString('base64'),
    wrappedKeys: {
      organization: wrappedOrg.toString('base64'),
      researcher: wrappedResearcher.toString('base64'),
    },
    recipientFingerprints: {
      organization: computePublicKeyFingerprint(params.organizationPublicKeyPem),
      researcher: computePublicKeyFingerprint(params.researcherPublicKeyPem),
    },
  };
}

export function unsealReportWithPrivateKey(params: {
  envelope: HybridEncryptedEnvelope;
  recipientRole: 'organization' | 'researcher';
  privateKeyPem: string;
}): string {
  const wrappedB64 = params.envelope.wrappedKeys[params.recipientRole];
  if (!wrappedB64) {
    throw new ApiError(403, 'No wrapped key exists for this recipient role');
  }

  let dek: Buffer;
  try {
    dek = crypto.privateDecrypt(
      {
        key: params.privateKeyPem,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256',
      },
      Buffer.from(wrappedB64, 'base64'),
    );
  } catch {
    throw new ApiError(403, 'Private key failed to unwrap report encryption key');
  }

  try {
    const iv = Buffer.from(params.envelope.iv, 'base64');
    const aad = Buffer.from(params.envelope.aad, 'base64');
    const combined = Buffer.from(params.envelope.ciphertextWithTag, 'base64');
    if (combined.length < 16) {
      throw new ApiError(400, 'Corrupted AES-GCM ciphertext');
    }

    const ciphertext = combined.subarray(0, combined.length - 16);
    const authTag = combined.subarray(combined.length - 16);

    const decipher = crypto.createDecipheriv('aes-256-gcm', dek, iv);
    decipher.setAAD(aad);
    decipher.setAuthTag(authTag);

    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plaintext.toString('utf8');
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, 'Authenticated decryption failed: ciphertext or AAD was tampered');
  } finally {
    dek.fill(0);
  }
}

export function computeReportDigestBytes32(payload: string | Buffer): string {
  const hash = crypto.createHash('sha256').update(payload).digest('hex');
  return `0x${hash}`;
}
