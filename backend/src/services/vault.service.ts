import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';
import { HybridEncryptedEnvelope } from './crypto.service';

const VAULT_KEY_PATTERN = /^[a-f0-9]{32,64}\.enc\.json$/;

function resolveVaultFilePath(objectKey: string): string {
  if (!VAULT_KEY_PATTERN.test(objectKey)) {
    throw new ApiError(400, 'Invalid encrypted vault reference');
  }
  const baseDir = path.resolve(env.VAULT_STORAGE_DIR);
  const fullPath = path.resolve(baseDir, objectKey);
  if (!fullPath.startsWith(baseDir)) {
    throw new ApiError(403, 'Path traversal attempt blocked');
  }
  return fullPath;
}

export async function storeEncryptedEnvelopeInVault(
  envelope: HybridEncryptedEnvelope,
): Promise<{ vaultObjectKey: string; encryptedEnvelopeHash: string }> {
  const baseDir = path.resolve(env.VAULT_STORAGE_DIR);
  await fs.mkdir(baseDir, { recursive: true, mode: 0o700 });

  const objectKey = `${crypto.randomBytes(24).toString('hex')}.enc.json`;
  const filePath = resolveVaultFilePath(objectKey);
  const serialized = JSON.stringify(envelope);

  await fs.writeFile(filePath, serialized, { encoding: 'utf8', mode: 0o600 });

  const encryptedEnvelopeHash = `0x${crypto
    .createHash('sha256')
    .update(serialized, 'utf8')
    .digest('hex')}`;

  return { vaultObjectKey: objectKey, encryptedEnvelopeHash };
}

export async function readEncryptedEnvelopeFromVault(
  objectKey: string,
): Promise<HybridEncryptedEnvelope> {
  const filePath = resolveVaultFilePath(objectKey);
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as HybridEncryptedEnvelope;
  } catch {
    throw new ApiError(404, 'Encrypted vulnerability envelope is missing or has been purged');
  }
}

export async function purgeEncryptedEnvelopeFromVault(objectKey: string): Promise<void> {
  const filePath = resolveVaultFilePath(objectKey);
  try {
    const stat = await fs.stat(filePath);
    if (stat.size > 0) {
      // Overwrite with random bytes prior to unlinking for secure retention disposal
      await fs.writeFile(filePath, crypto.randomBytes(stat.size));
    }
    await fs.unlink(filePath);
  } catch {
    // Already absent
  }
}
