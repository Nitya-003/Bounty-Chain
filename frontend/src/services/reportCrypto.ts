export interface ConfidentialAttachmentPayload {
  sanitizedFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  base64Content: string;
}

export interface ConfidentialReportPlaintext {
  title: string;
  category: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  affectedAsset: string;
  description: string;
  reproductionSteps: string;
  impact: string;
  remediation: string;
  attachments: ConfidentialAttachmentPayload[];
}

export interface HybridEncryptedEnvelope {
  version: 'bountychain-e2ee-v1';
  cipher: 'AES-256-GCM';
  keyWrapAlgorithm: 'RSA-OAEP-SHA256';
  iv: string;
  aad: string;
  ciphertextWithTag: string;
  wrappedKeys: {
    organization: string;
    researcher: string;
  };
  recipientFingerprints: {
    organization: string;
    researcher: string;
  };
}

export interface EncryptedPrivateKeyBackup {
  version: 'bountychain-key-v1';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  wrappedPrivateKey: string;
  publicKeyPem: string;
  fingerprint: string;
  createdAt: string;
}

const ALLOWED_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.json',
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.zip',
]);

const ALLOWED_MIMES = new Set([
  'text/plain',
  'text/markdown',
  'application/json',
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/zip',
  'application/x-zip-compressed',
  '', // Some OS browsers omit MIME for .md
]);

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const MAX_ATTACHMENTS = 3;

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function arrayBufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function derToPem(der: ArrayBuffer, label: 'PUBLIC KEY' | 'PRIVATE KEY'): string {
  const b64 = bytesToBase64(new Uint8Array(der));
  const lines = b64.match(/.{1,64}/g) ?? [b64];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----`;
}

function pemToDer(pem: string): Uint8Array {
  const stripped = pem
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  return base64ToBytes(stripped);
}

export async function sha256Bytes32(input: string | Uint8Array): Promise<string> {
  const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer,
  );
  return `0x${arrayBufferToHex(digest)}`;
}

export async function computeSpkiFingerprint(publicKeyPem: string): Promise<string> {
  const der = pemToDer(publicKeyPem);
  const digest = await crypto.subtle.digest('SHA-256', der.buffer as ArrayBuffer);
  return arrayBufferToHex(digest);
}

export async function importRsaPublicKey(publicKeyPem: string): Promise<CryptoKey> {
  const der = pemToDer(publicKeyPem);
  return crypto.subtle.importKey(
    'spki',
    der.buffer as ArrayBuffer,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    true,
    ['encrypt'],
  );
}

export async function importRsaPrivateKey(pkcs8Der: ArrayBuffer): Promise<CryptoKey> {
  return crypto.subtle.importKey('pkcs8', pkcs8Der, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, [
    'decrypt',
  ]);
}

async function derivePassphraseKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}

export async function generateEncryptedKeyBackup(passphrase: string): Promise<{
  backup: EncryptedPrivateKeyBackup;
  privateKey: CryptoKey;
}> {
  if (passphrase.length < 8) {
    throw new Error('Passphrase must be at least 8 characters to protect your private key.');
  }

  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt'],
  );

  const [spkiDer, pkcs8Der] = await Promise.all([
    crypto.subtle.exportKey('spki', keyPair.publicKey),
    crypto.subtle.exportKey('pkcs8', keyPair.privateKey),
  ]);

  const publicKeyPem = derToPem(spkiDer, 'PUBLIC KEY');
  const fingerprint = await computeSpkiFingerprint(publicKeyPem);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 210000;
  const wrappingKey = await derivePassphraseKey(passphrase, salt, iterations, ['encrypt']);

  const wrappedPrivateKey = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    wrappingKey,
    pkcs8Der,
  );

  // Re-import private key as non-extractable runtime CryptoKey
  const runtimePrivateKey = await importRsaPrivateKey(pkcs8Der);

  return {
    backup: {
      version: 'bountychain-key-v1',
      kdf: 'PBKDF2-SHA256',
      iterations,
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      wrappedPrivateKey: bytesToBase64(new Uint8Array(wrappedPrivateKey)),
      publicKeyPem,
      fingerprint,
      createdAt: new Date().toISOString(),
    },
    privateKey: runtimePrivateKey,
  };
}

export async function unlockPrivateKeyFromBackup(
  backup: EncryptedPrivateKeyBackup,
  passphrase: string,
): Promise<CryptoKey> {
  const salt = base64ToBytes(backup.salt);
  const iv = base64ToBytes(backup.iv);
  const wrapped = base64ToBytes(backup.wrappedPrivateKey);

  const unwrappingKey = await derivePassphraseKey(passphrase, salt, backup.iterations, ['decrypt']);

  try {
    const pkcs8Der = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      unwrappingKey,
      wrapped.buffer as ArrayBuffer,
    );
    return await importRsaPrivateKey(pkcs8Der);
  } catch {
    throw new Error('Incorrect passphrase or corrupted key backup.');
  }
}

export async function validateAndEncodeAttachments(
  files: File[],
): Promise<ConfidentialAttachmentPayload[]> {
  if (files.length > MAX_ATTACHMENTS) {
    throw new Error(`Maximum ${MAX_ATTACHMENTS} supporting attachments allowed per report.`);
  }

  const encoded: ConfidentialAttachmentPayload[] = [];
  for (const file of files) {
    const extIdx = file.name.lastIndexOf('.');
    const ext = extIdx >= 0 ? file.name.slice(extIdx).toLowerCase() : '';
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new Error(`Unsupported file extension "${ext}" on ${file.name}.`);
    }
    if (!ALLOWED_MIMES.has(file.type)) {
      throw new Error(`Disallowed MIME type "${file.type}" on ${file.name}.`);
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      throw new Error(`${file.name} exceeds 5 MB attachment limit.`);
    }

    const buffer = new Uint8Array(await file.arrayBuffer());

    // Reject Windows PE (MZ) and Linux ELF binaries disguised with safe extensions
    if (
      (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) ||
      (buffer.length >= 4 &&
        buffer[0] === 0x7f &&
        buffer[1] === 0x45 &&
        buffer[2] === 0x4c &&
        buffer[3] === 0x46)
    ) {
      throw new Error(`Executable binary signature rejected in ${file.name}.`);
    }

    const sanitizedFilename =
      file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'evidence.bin';
    const sha256 = await sha256Bytes32(buffer);

    encoded.push({
      sanitizedFilename,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      sha256,
      base64Content: bytesToBase64(buffer),
    });
  }

  return encoded;
}

export async function sealReportClientSide(params: {
  report: ConfidentialReportPlaintext;
  bountyId: string;
  researcherAddress: string;
  organizationPublicKeyPem: string;
  researcherPublicKeyPem: string;
}): Promise<{ envelope: HybridEncryptedEnvelope; reportHash: string }> {
  const plaintextJson = JSON.stringify(params.report);
  const reportHash = await sha256Bytes32(plaintextJson);

  const aadObject = {
    bountyId: params.bountyId,
    researcherAddress: params.researcherAddress.toLowerCase(),
    protocol: 'bountychain-e2ee-v1',
  };
  const aadBytes = new TextEncoder().encode(JSON.stringify(aadObject));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const rawDek = crypto.getRandomValues(new Uint8Array(32));

  const aesKey = await crypto.subtle.importKey('raw', rawDek, 'AES-GCM', false, ['encrypt']);
  const ciphertextBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: aadBytes,
    },
    aesKey,
    new TextEncoder().encode(plaintextJson),
  );

  const [orgPubKey, resPubKey, orgFingerprint, resFingerprint] = await Promise.all([
    importRsaPublicKey(params.organizationPublicKeyPem),
    importRsaPublicKey(params.researcherPublicKeyPem),
    computeSpkiFingerprint(params.organizationPublicKeyPem),
    computeSpkiFingerprint(params.researcherPublicKeyPem),
  ]);

  const [wrappedOrgBuf, wrappedResBuf] = await Promise.all([
    crypto.subtle.encrypt({ name: 'RSA-OAEP' }, orgPubKey, rawDek),
    crypto.subtle.encrypt({ name: 'RSA-OAEP' }, resPubKey, rawDek),
  ]);

  // Clear raw DEK bytes after wrapping
  rawDek.fill(0);

  return {
    reportHash,
    envelope: {
      version: 'bountychain-e2ee-v1',
      cipher: 'AES-256-GCM',
      keyWrapAlgorithm: 'RSA-OAEP-SHA256',
      iv: bytesToBase64(iv),
      aad: bytesToBase64(aadBytes),
      ciphertextWithTag: bytesToBase64(new Uint8Array(ciphertextBuffer)),
      wrappedKeys: {
        organization: bytesToBase64(new Uint8Array(wrappedOrgBuf)),
        researcher: bytesToBase64(new Uint8Array(wrappedResBuf)),
      },
      recipientFingerprints: {
        organization: orgFingerprint,
        researcher: resFingerprint,
      },
    },
  };
}

export async function decryptReportClientSide(params: {
  envelope: HybridEncryptedEnvelope;
  recipientRole: 'organization' | 'researcher';
  privateKey: CryptoKey;
  expectedReportHash?: string;
}): Promise<ConfidentialReportPlaintext> {
  const wrappedB64 = params.envelope.wrappedKeys[params.recipientRole];
  if (!wrappedB64) {
    throw new Error('No wrapped key found for your account role.');
  }

  let rawDekBuf: ArrayBuffer;
  try {
    const wrappedBytes = base64ToBytes(wrappedB64);
    rawDekBuf = await crypto.subtle.decrypt(
      { name: 'RSA-OAEP' },
      params.privateKey,
      wrappedBytes.buffer as ArrayBuffer,
    );
  } catch {
    throw new Error('Your private key could not unwrap this report DEK (unauthorized key).');
  }

  try {
    const aesKey = await crypto.subtle.importKey('raw', rawDekBuf, 'AES-GCM', false, ['decrypt']);
    const iv = base64ToBytes(params.envelope.iv);
    const aad = base64ToBytes(params.envelope.aad);
    const ciphertext = base64ToBytes(params.envelope.ciphertextWithTag);

    const plaintextBuf = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv.buffer as ArrayBuffer,
        additionalData: aad.buffer as ArrayBuffer,
      },
      aesKey,
      ciphertext.buffer as ArrayBuffer,
    );

    const plaintextJson = new TextDecoder().decode(plaintextBuf);
    if (params.expectedReportHash) {
      const actualHash = await sha256Bytes32(plaintextJson);
      if (actualHash.toLowerCase() !== params.expectedReportHash.toLowerCase()) {
        throw new Error(
          'Integrity check failed: decrypted payload hash does not match commitment.',
        );
      }
    }

    return JSON.parse(plaintextJson) as ConfidentialReportPlaintext;
  } catch (err) {
    if (err instanceof Error && err.message.includes('Integrity check')) throw err;
    throw new Error('AES-GCM authenticated decryption failed (tampered ciphertext or AAD).');
  } finally {
    new Uint8Array(rawDekBuf).fill(0);
  }
}
