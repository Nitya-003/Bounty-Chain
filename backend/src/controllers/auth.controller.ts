import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { verifyMessage } from 'ethers';
import { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { assertDatabaseConnected } from '../db/mongoose';
import { Organization } from '../models/Organization';
import { Reputation } from '../models/Reputation';
import { IUser, User } from '../models/User';
import { WalletChallenge } from '../models/WalletChallenge';
import { recordAuditLog } from '../services/audit.service';
import {
  hashRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../services/token.service';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

const ethAddressRegex = /^0x[a-fA-F0-9]{40}$/;
const SIWE_CHALLENGE_TTL_MS = 5 * 60 * 1000;

function extractAllowedDomains(): Set<string> {
  const allowed = new Set<string>();
  for (const origin of env.CORS_ORIGIN.split(',')) {
    const trimmed = origin.trim();
    if (!trimmed) continue;
    try {
      allowed.add(new URL(trimmed).host.toLowerCase());
    } catch {
      allowed.add(trimmed.toLowerCase());
    }
  }
  if (env.NODE_ENV !== 'production') {
    allowed.add('localhost:5173');
    allowed.add('127.0.0.1:5173');
  }
  return allowed;
}

export function normalizeAndValidateSiweDomain(rawDomain: string): string {
  const clean = rawDomain.trim().toLowerCase();
  if (!clean || /[\s\r\n/\\]/.test(clean) || !/^[a-z0-9.-]+(:\d+)?$/.test(clean)) {
    throw new ApiError(400, 'Invalid SIWE domain');
  }
  const allowed = extractAllowedDomains();
  if (!allowed.has(clean)) {
    throw new ApiError(400, 'SIWE domain is not in the configured origin allowlist');
  }
  return clean;
}

export const registerSchema = {
  body: z.object({
    email: z.string().email(),
    password: z.string().min(8).max(128),
    handle: z.string().min(2).max(64),
    role: z.enum(['researcher', 'organization']).default('researcher'),
    walletAddress: z.string().regex(ethAddressRegex, 'Invalid Ethereum address').optional(),
    walletSignature: z.string().min(10).optional(),
    organizationName: z.string().min(2).max(120).optional(),
    bio: z.string().max(1000).optional(),
    specialties: z.array(z.string().min(1)).default([]),
  }),
};

export const loginSchema = {
  body: z.object({
    email: z.string().email(),
    password: z.string().min(1),
  }),
};

export const walletChallengeSchema = {
  body: z.object({
    walletAddress: z.string().regex(ethAddressRegex, 'Invalid Ethereum address'),
    role: z.enum(['researcher', 'organization']).optional(),
    chainId: z.coerce.number().int().positive().default(env.CHAIN_ID),
    domain: z.string().min(1).max(200).default('localhost:5173'),
  }),
};

export const walletVerifySchema = {
  body: z.object({
    walletAddress: z.string().regex(ethAddressRegex, 'Invalid Ethereum address'),
    signature: z.string().min(10),
    message: z.string().min(20).optional(),
    handle: z.string().min(2).max(64).optional(),
    role: z.enum(['researcher', 'organization']).optional(),
  }),
};

export const linkWalletSchema = {
  body: z.object({
    walletAddress: z.string().regex(ethAddressRegex, 'Invalid Ethereum address'),
    signature: z.string().min(10),
    message: z.string().min(20).optional(),
  }),
};

export const refreshSchema = {
  body: z.object({
    refreshToken: z.string().min(10),
  }),
};

export const logoutSchema = {
  body: z.object({
    refreshToken: z.string().min(10).optional(),
    allSessions: z.boolean().optional(),
  }),
};

export const updateProfileSchema = {
  body: z.object({
    handle: z.string().min(2).max(64).optional(),
    bio: z.string().max(1000).optional(),
    specialties: z.array(z.string().min(1)).optional(),
  }),
};

async function issueTokensForUser(user: IUser) {
  const accessToken = signAccessToken({
    userId: String(user._id),
    role: user.role,
    handle: user.handle,
  });
  const refreshToken = signRefreshToken(String(user._id));
  const refreshHash = hashRefreshToken(refreshToken);

  user.refreshTokenHashes = [...(user.refreshTokenHashes ?? []).slice(-4), refreshHash];
  user.lastLoginAt = new Date();
  await user.save();

  return { accessToken, refreshToken };
}

function buildSiweMessage(params: {
  domain: string;
  walletAddress: string;
  nonce: string;
  chainId: number;
  issuedAt: string;
  expiresAt: string;
}): string {
  return [
    `${params.domain} wants you to sign in with your Ethereum account:`,
    params.walletAddress,
    '',
    'Sign in to BountyChain to authenticate your Web3 security session.',
    '',
    `URI: ${env.NODE_ENV === 'production' ? 'https' : 'http'}://${params.domain}`,
    'Version: 1',
    `Chain ID: ${params.chainId}`,
    `Nonce: ${params.nonce}`,
    `Issued At: ${params.issuedAt}`,
    `Expiration Time: ${params.expiresAt}`,
  ].join('\n');
}

async function consumeVerifiedWalletChallenge(params: {
  walletAddress: string;
  signature: string;
  message?: string;
}) {
  const normalizedAddress = params.walletAddress.toLowerCase();
  const challenge = await WalletChallenge.findOne({ walletAddress: normalizedAddress });
  if (!challenge) {
    throw new ApiError(400, 'No active wallet authentication challenge found');
  }

  if (challenge.expiresAt.getTime() <= Date.now()) {
    await WalletChallenge.deleteOne({ _id: challenge._id });
    throw new ApiError(401, 'Wallet authentication challenge has expired');
  }

  if (challenge.chainId !== env.CHAIN_ID) {
    throw new ApiError(400, 'Challenge chainId does not match configured network');
  }

  if (params.message && params.message !== challenge.message) {
    throw new ApiError(400, 'Signed message does not match issued SIWE challenge');
  }

  let recoveredAddress: string;
  try {
    recoveredAddress = verifyMessage(challenge.message, params.signature).toLowerCase();
  } catch {
    throw new ApiError(401, 'Malformed wallet signature');
  }

  if (recoveredAddress !== normalizedAddress) {
    throw new ApiError(401, 'Wallet signature verification failed');
  }

  // Atomically consume single-use challenge to prevent concurrent replay
  const consumed = await WalletChallenge.findOneAndDelete({
    _id: challenge._id,
    nonce: challenge.nonce,
  });
  if (!consumed) {
    throw new ApiError(401, 'Wallet authentication challenge already consumed');
  }

  return consumed;
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const {
    email,
    password,
    handle,
    role,
    walletAddress,
    walletSignature,
    organizationName,
    bio,
    specialties,
  } = req.body;

  let verifiedWallet: string | undefined;
  if (walletAddress) {
    if (!walletSignature) {
      throw new ApiError(
        400,
        'Wallet signature verification is required to attach a wallet during registration',
      );
    }
    const normalized = walletAddress.toLowerCase();
    const walletInUse = await User.findOne({ walletAddress: normalized }).lean();
    if (walletInUse) {
      throw new ApiError(409, 'Wallet address is already linked to an account');
    }
    await consumeVerifiedWalletChallenge({
      walletAddress: normalized,
      signature: walletSignature,
    });
    verifiedWallet = normalized;
  }

  const existing = await User.findOne({
    $or: [{ email: email.toLowerCase() }, { handle }],
  }).lean();
  if (existing) {
    throw new ApiError(409, 'Email or handle is already registered');
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await User.create({
    email: email.toLowerCase(),
    passwordHash,
    handle,
    role,
    walletAddress: verifiedWallet,
    bio,
    specialties,
  });

  if (role === 'researcher') {
    await Reputation.create({
      userId: user._id,
      walletAddress: user.walletAddress,
      handle: user.handle,
    });
  } else if (role === 'organization' && organizationName) {
    const slugBase = organizationName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    await Organization.create({
      ownerUserId: user._id,
      name: organizationName,
      slug: `${slugBase || 'org'}-${String(user._id).slice(-6)}`,
      walletAddress: user.walletAddress ?? '0x0000000000000000000000000000000000000000',
      securityEmail: email.toLowerCase(),
      description: bio || `${organizationName} bug bounty program`,
    });
  }

  const tokens = await issueTokensForUser(user);

  await recordAuditLog({
    actorUserId: String(user._id),
    actorRole: user.role,
    action: 'AUTH_REGISTER',
    resourceType: 'User',
    resourceId: String(user._id),
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    data: {
      user: {
        id: user._id,
        email: user.email,
        handle: user.handle,
        role: user.role,
        walletAddress: user.walletAddress,
      },
      ...tokens,
    },
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase() }).select(
    '+passwordHash +refreshTokenHashes',
  );
  if (!user || !user.passwordHash) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new ApiError(401, 'Invalid email or password');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'Account is disabled');
  }

  const tokens = await issueTokensForUser(user);

  await recordAuditLog({
    actorUserId: String(user._id),
    actorRole: user.role,
    action: 'AUTH_LOGIN',
    resourceType: 'User',
    resourceId: String(user._id),
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    data: {
      user: {
        id: user._id,
        email: user.email,
        handle: user.handle,
        role: user.role,
        walletAddress: user.walletAddress,
      },
      ...tokens,
    },
  });
});

export const requestWalletChallenge = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const normalizedAddress = req.body.walletAddress.toLowerCase();
  const requestedChainId = Number(req.body.chainId ?? env.CHAIN_ID);
  if (requestedChainId !== env.CHAIN_ID) {
    throw new ApiError(400, `Unsupported chainId ${requestedChainId}; expected ${env.CHAIN_ID}`);
  }

  const validatedDomain = normalizeAndValidateSiweDomain(req.body.domain ?? 'localhost:5173');
  const nonce = crypto.randomBytes(16).toString('hex');
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + SIWE_CHALLENGE_TTL_MS);
  const siweMessage = buildSiweMessage({
    domain: validatedDomain,
    walletAddress: normalizedAddress,
    nonce,
    chainId: requestedChainId,
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  });

  await WalletChallenge.findOneAndUpdate(
    { walletAddress: normalizedAddress },
    {
      walletAddress: normalizedAddress,
      nonce,
      message: siweMessage,
      domain: validatedDomain,
      chainId: requestedChainId,
      role: req.body.role === 'organization' ? 'organization' : 'researcher',
      expiresAt,
    },
    { upsert: true, new: true },
  );

  res.status(200).json({
    success: true,
    data: {
      walletAddress: normalizedAddress,
      nonce,
      message: siweMessage,
      expiresAt: expiresAt.toISOString(),
    },
  });
});

export const verifyWalletSignature = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const normalizedAddress = req.body.walletAddress.toLowerCase();
  const { signature, handle, message } = req.body;

  const consumedChallenge = await consumeVerifiedWalletChallenge({
    walletAddress: normalizedAddress,
    signature,
    message,
  });

  let user = await User.findOne({ walletAddress: normalizedAddress }).select('+refreshTokenHashes');
  if (!user) {
    const requestedRole = req.body.role ?? consumedChallenge.role ?? 'researcher';
    const initialHandle = handle?.trim() || `wallet_${normalizedAddress.slice(2, 14)}`;
    user = await User.create({
      handle: initialHandle,
      role: requestedRole,
      walletAddress: normalizedAddress,
    });
    if (user.role === 'researcher') {
      await Reputation.create({
        userId: user._id,
        walletAddress: normalizedAddress,
        handle: user.handle,
      });
    }
  } else {
    if (!user.isActive) {
      throw new ApiError(403, 'Account is disabled');
    }
    if (handle && user.handle.startsWith('wallet_')) {
      user.handle = handle.trim();
      await Reputation.updateOne({ userId: user._id }, { $set: { handle: user.handle } });
    }
  }

  const tokens = await issueTokensForUser(user);

  await recordAuditLog({
    actorUserId: String(user._id),
    actorRole: user.role,
    action: 'AUTH_WALLET_LOGIN',
    resourceType: 'User',
    resourceId: String(user._id),
    ipAddress: req.ip,
    metadata: { walletAddress: normalizedAddress },
  });

  res.status(200).json({
    success: true,
    data: {
      user: {
        id: user._id,
        email: user.email,
        handle: user.handle,
        role: user.role,
        walletAddress: user.walletAddress,
      },
      ...tokens,
    },
  });
});

export const linkVerifiedWallet = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const normalizedAddress = req.body.walletAddress.toLowerCase();

  await consumeVerifiedWalletChallenge({
    walletAddress: normalizedAddress,
    signature: req.body.signature,
    message: req.body.message,
  });

  const conflict = await User.findOne({
    walletAddress: normalizedAddress,
    _id: { $ne: req.auth?.userId },
  }).lean();
  if (conflict) {
    throw new ApiError(409, 'Wallet address is already linked to another account');
  }

  const updated = await User.findByIdAndUpdate(
    req.auth?.userId,
    { $set: { walletAddress: normalizedAddress } },
    { new: true, runValidators: true },
  ).lean();
  if (!updated) {
    throw new ApiError(404, 'User profile not found');
  }

  await Reputation.updateOne(
    { userId: req.auth?.userId },
    { $set: { walletAddress: normalizedAddress } },
  );
  await Organization.updateOne(
    { ownerUserId: req.auth?.userId },
    { $set: { walletAddress: normalizedAddress } },
  );

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'AUTH_WALLET_LINK',
    resourceType: 'User',
    resourceId: String(req.auth?.userId),
    ipAddress: req.ip,
    metadata: { walletAddress: normalizedAddress },
  });

  res.status(200).json({ success: true, data: updated });
});

export const refreshSession = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const { refreshToken } = req.body;
  const payload = verifyRefreshToken(refreshToken);

  const user = await User.findById(payload.sub).select('+refreshTokenHashes');
  if (!user || !user.isActive) {
    throw new ApiError(401, 'Invalid refresh token session');
  }

  const incomingHash = hashRefreshToken(refreshToken);
  if (!user.refreshTokenHashes.includes(incomingHash)) {
    // Possible token reuse: revoke active refresh tokens
    user.refreshTokenHashes = [];
    await user.save();
    throw new ApiError(401, 'Refresh token is revoked or already rotated');
  }

  // Remove used refresh token before issuing new pair
  user.refreshTokenHashes = user.refreshTokenHashes.filter((h) => h !== incomingHash);
  const tokens = await issueTokensForUser(user);

  res.status(200).json({
    success: true,
    data: tokens,
  });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const { refreshToken, allSessions } = (req.body ?? {}) as {
    refreshToken?: string;
    allSessions?: boolean;
  };
  if (req.auth) {
    if (allSessions) {
      await User.updateOne({ _id: req.auth.userId }, { $set: { refreshTokenHashes: [] } });
    } else if (refreshToken) {
      const incomingHash = hashRefreshToken(refreshToken);
      await User.updateOne(
        { _id: req.auth.userId },
        { $pull: { refreshTokenHashes: incomingHash } },
      );
    }
  }
  res.status(200).json({ success: true, data: { loggedOut: true } });
});

export const getCurrentProfile = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const user = await User.findById(req.auth?.userId).lean();
  if (!user) {
    throw new ApiError(404, 'User profile not found');
  }
  res.status(200).json({ success: true, data: user });
});

export const updateCurrentProfile = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const updates: Record<string, unknown> = {};
  if (req.body.handle !== undefined) updates.handle = req.body.handle;
  if (req.body.bio !== undefined) updates.bio = req.body.bio;
  if (req.body.specialties !== undefined) updates.specialties = req.body.specialties;

  const updated = await User.findByIdAndUpdate(req.auth?.userId, updates, {
    new: true,
    runValidators: true,
  }).lean();
  if (!updated) {
    throw new ApiError(404, 'User profile not found');
  }

  if (req.body.handle !== undefined) {
    await Reputation.updateOne({ userId: req.auth?.userId }, { $set: { handle: updated.handle } });
  }

  res.status(200).json({ success: true, data: updated });
});
