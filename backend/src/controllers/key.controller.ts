import crypto from 'node:crypto';
import { verifyMessage } from 'ethers';
import { Request, Response } from 'express';
import { z } from 'zod';
import { assertDatabaseConnected } from '../db/mongoose';
import { Bounty } from '../models/Bounty';
import { Organization } from '../models/Organization';
import { User } from '../models/User';
import { recordAuditLog } from '../services/audit.service';
import { computePublicKeyFingerprint } from '../services/crypto.service';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

export const registerPublicKeySchema = {
  body: z.object({
    publicKeyPem: z
      .string()
      .min(100)
      .max(4096)
      .refine((val) => val.includes('BEGIN PUBLIC KEY'), 'Must be a valid SPKI PEM public key'),
    walletSignature: z.string().min(10).optional(),
    walletAddress: z
      .string()
      .regex(/^0x[a-fA-F0-9]{40}$/)
      .optional(),
  }),
};

export function buildKeyBindingMessage(fingerprint: string, walletAddress: string): string {
  return `Bind BountyChain RSA-OAEP Public Key\nFingerprint: ${fingerprint}\nWallet: ${walletAddress.toLowerCase()}`;
}

export function assertValidRsaPublicKeyPem(publicKeyPem: string): void {
  const keyObj = crypto.createPublicKey(publicKeyPem);
  if (keyObj.asymmetricKeyType !== 'rsa') {
    throw new ApiError(400, 'Public key must use RSA-OAEP algorithm');
  }
  const modulusLength = keyObj.asymmetricKeyDetails?.modulusLength ?? 0;
  if (modulusLength < 2048) {
    throw new ApiError(400, 'RSA public key modulus must be at least 2048 bits');
  }
}

export const registerPublicKey = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const { publicKeyPem, walletSignature, walletAddress } = req.body;

  let fingerprint: string;
  try {
    assertValidRsaPublicKeyPem(publicKeyPem);
    fingerprint = computePublicKeyFingerprint(publicKeyPem);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, 'Invalid SPKI RSA-OAEP public key PEM');
  }

  const accountWallet = req.auth?.walletAddress?.toLowerCase();
  const requestedWallet = walletAddress?.toLowerCase();
  if (requestedWallet && accountWallet && requestedWallet !== accountWallet) {
    throw new ApiError(403, 'Provided walletAddress does not match your authenticated wallet');
  }
  const targetWallet = accountWallet ?? requestedWallet;
  if (walletSignature) {
    if (!targetWallet) {
      throw new ApiError(400, 'Wallet address required when providing key binding signature');
    }
    const expected = buildKeyBindingMessage(fingerprint, targetWallet);
    let recovered: string;
    try {
      recovered = verifyMessage(expected, walletSignature).toLowerCase();
    } catch {
      throw new ApiError(400, 'Malformed wallet key binding signature');
    }
    if (recovered !== targetWallet) {
      throw new ApiError(403, 'Key binding signature does not match wallet address');
    }
  }

  await User.updateOne(
    { _id: req.auth?.userId },
    {
      $set: {
        encryptionPublicKeyPem: publicKeyPem,
        encryptionKeyFingerprint: fingerprint,
        ...(walletSignature ? { encryptionKeyBindingSignature: walletSignature } : {}),
      },
    },
  );

  if (req.auth?.role === 'organization') {
    await Organization.updateOne(
      { ownerUserId: req.auth.userId },
      {
        $set: {
          encryptionPublicKeyPem: publicKeyPem,
          encryptionKeyFingerprint: fingerprint,
          ...(walletSignature ? { encryptionKeyBindingSignature: walletSignature } : {}),
        },
      },
    );
  }

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'KEY_REGISTER_PUBLIC',
    resourceType: 'EncryptionKey',
    resourceId: fingerprint,
    ipAddress: req.ip,
    metadata: { authenticatedBinding: Boolean(walletSignature) },
  });

  res.status(200).json({
    success: true,
    data: {
      fingerprint,
      publicKeyPem,
      authenticatedBinding: Boolean(walletSignature),
    },
  });
});

export const getRecipientPublicKeyForBounty = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const bounty = await Bounty.findById(req.params.bountyId).lean();
  if (!bounty) {
    throw new ApiError(404, 'Bounty program not found');
  }

  let orgKeyPem: string | undefined;
  let orgFingerprint: string | undefined;
  let bindingSignature: string | undefined;

  if (bounty.organizationId) {
    const org = await Organization.findById(bounty.organizationId).lean();
    orgKeyPem = org?.encryptionPublicKeyPem;
    orgFingerprint = org?.encryptionKeyFingerprint;
    bindingSignature = org?.encryptionKeyBindingSignature;
  }

  if ((!orgKeyPem || !bindingSignature) && bounty.organizationUserId) {
    const owner = await User.findById(bounty.organizationUserId).lean();
    orgKeyPem = orgKeyPem ?? owner?.encryptionPublicKeyPem;
    orgFingerprint = orgFingerprint ?? owner?.encryptionKeyFingerprint;
    bindingSignature = bindingSignature ?? owner?.encryptionKeyBindingSignature;
  }

  if (!orgKeyPem || !orgFingerprint) {
    throw new ApiError(404, 'Target organization has not registered an encryption public key yet');
  }

  res.status(200).json({
    success: true,
    data: {
      bountyId: bounty._id,
      organizationAddress: bounty.organizationAddress,
      publicKeyPem: orgKeyPem,
      fingerprint: orgFingerprint,
      bindingSignature,
    },
  });
});
