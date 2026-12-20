import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

export interface IpfsPinResult {
  cid: string;
  provider: 'pinata' | 'ipfs-kubo';
  gatewayUrl: string;
}

export function isIpfsConfigured(): boolean {
  return Boolean(env.PINATA_JWT || env.IPFS_API_URL);
}

/**
 * Pins opaque client-encrypted envelopes to IPFS via Pinata or local Kubo API.
 * Uses strictly non-identifying metadata labels so zero confidential report details leak to public IPFS metadata.
 */
export async function pinEncryptedPayloadToIpfs(
  opaqueEnvelope: Record<string, unknown>,
  shortOpaqueId: string,
): Promise<IpfsPinResult> {
  const safeName = `bountychain-sealed-${shortOpaqueId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`;

  if (env.PINATA_JWT) {
    const response = await fetch('https://api.pinata.cloud/pinning/pinJSONToIPFS', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.PINATA_JWT}`,
      },
      body: JSON.stringify({
        pinataMetadata: { name: safeName },
        pinataContent: opaqueEnvelope,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      throw new ApiError(502, 'Pinata IPFS pinning failed');
    }

    const data = (await response.json()) as { IpfsHash?: string };
    if (!data.IpfsHash) {
      throw new ApiError(502, 'Pinata response missing IpfsHash');
    }

    return {
      cid: data.IpfsHash,
      provider: 'pinata',
      gatewayUrl: `${env.IPFS_GATEWAY_URL.replace(/\/$/, '')}/${data.IpfsHash}`,
    };
  }

  if (env.IPFS_API_URL) {
    const formData = new FormData();
    const blob = new Blob([JSON.stringify(opaqueEnvelope)], { type: 'application/json' });
    formData.append('file', blob, `${safeName}.json`);

    const endpoint = `${env.IPFS_API_URL.replace(/\/$/, '')}/api/v0/add?pin=true`;
    const response = await fetch(endpoint, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      throw new ApiError(502, 'Local IPFS Kubo upload failed');
    }

    const data = (await response.json()) as { Hash?: string };
    if (!data.Hash) {
      throw new ApiError(502, 'IPFS Kubo response missing Hash');
    }

    return {
      cid: data.Hash,
      provider: 'ipfs-kubo',
      gatewayUrl: `${env.IPFS_GATEWAY_URL.replace(/\/$/, '')}/${data.Hash}`,
    };
  }

  throw new ApiError(
    503,
    'IPFS storage is not configured. Provide PINATA_JWT or IPFS_API_URL in backend .env.',
  );
}

/**
 * Best-effort unpin of an encrypted payload from Pinata or local Kubo during retention purge.
 */
export async function unpinEncryptedPayloadFromIpfs(cid: string): Promise<void> {
  if (!cid) return;
  try {
    if (env.PINATA_JWT) {
      await fetch(`https://api.pinata.cloud/pinning/unpin/${encodeURIComponent(cid)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${env.PINATA_JWT}` },
        signal: AbortSignal.timeout(15000),
      });
      return;
    }
    if (env.IPFS_API_URL) {
      const endpoint = `${env.IPFS_API_URL.replace(/\/$/, '')}/api/v0/pin/rm?arg=${encodeURIComponent(cid)}`;
      await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
      });
    }
  } catch {
    // Best-effort unpin: vault destruction remains authoritative
  }
}
