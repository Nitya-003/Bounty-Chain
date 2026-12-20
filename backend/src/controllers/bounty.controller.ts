import { Request, Response } from 'express';
import { z } from 'zod';
import { assertDatabaseConnected } from '../db/mongoose';
import { Bounty } from '../models/Bounty';
import { Organization } from '../models/Organization';
import { recordAuditLog } from '../services/audit.service';
import { computeReportDigestBytes32 } from '../services/crypto.service';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

const ethAddressRegex = /^0x[a-fA-F0-9]{40}$/;

export const createBountySchema = {
  body: z.object({
    onChainBountyId: z.number().int().positive().optional(),
    organizationAddress: z.string().regex(ethAddressRegex, 'Invalid Ethereum address').optional(),
    organizationName: z.string().min(2).max(100),
    title: z.string().min(3).max(140),
    summary: z.string().min(10).max(5000),
    targetAsset: z.string().min(1).max(500),
    categories: z.array(z.string().min(1)).min(1),
    difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced', 'Expert']).default('Intermediate'),
    scopeAssets: z.array(z.string().min(1)).min(1),
    outOfScope: z.array(z.string().min(1)).default([]),
    severityLevels: z
      .array(
        z.object({
          severity: z.enum(['low', 'medium', 'high', 'critical']),
          minEth: z.string().regex(/^\d+(\.\d+)?$/),
          maxEth: z.string().regex(/^\d+(\.\d+)?$/),
        }),
      )
      .default([]),
    minRewardEth: z
      .string()
      .regex(/^\d+(\.\d+)?$/)
      .default('0.1'),
    maxRewardEth: z.string().regex(/^\d+(\.\d+)?$/, 'Must be a positive decimal ETH value'),
    escrowBalanceEth: z
      .string()
      .regex(/^\d+(\.\d+)?$/)
      .default('0'),
    deadline: z.string().datetime(),
    submissionRequirements: z.string().max(2000).default(''),
    rulesAndEligibility: z.string().max(2000).default(''),
    txHash: z
      .string()
      .regex(/^0x[a-fA-F0-9]{64}$/)
      .optional(),
  }),
};

export const updateBountySchema = {
  params: z.object({ id: z.string().min(1) }),
  body: z.object({
    summary: z.string().min(10).max(5000).optional(),
    scopeAssets: z.array(z.string().min(1)).min(1).optional(),
    outOfScope: z.array(z.string().min(1)).optional(),
    status: z.enum(['active', 'paused', 'cancelled', 'completed']).optional(),
    deadline: z.string().datetime().optional(),
    submissionRequirements: z.string().max(2000).optional(),
    rulesAndEligibility: z.string().max(2000).optional(),
  }),
};

export const listBountiesQuerySchema = {
  query: z.object({
    q: z.string().optional(),
    status: z.enum(['active', 'paused', 'cancelled', 'completed']).optional(),
    category: z.string().optional(),
    difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced', 'Expert']).optional(),
    minReward: z.coerce.number().nonnegative().optional(),
    maxReward: z.coerce.number().nonnegative().optional(),
    sort: z.enum(['newest', 'highest', 'popular']).default('newest'),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  }),
};

export const bountyIdParamSchema = {
  params: z.object({ id: z.string().min(1) }),
};

export const listBounties = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();

  const {
    q,
    status,
    category,
    difficulty,
    sort = 'newest',
    page = '1',
    limit = '12',
  } = req.query as Record<string, string | undefined>;

  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (category) filter.categories = category;
  if (difficulty) filter.difficulty = difficulty;
  if (q && q.trim()) {
    const escapedQuery = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { title: { $regex: escapedQuery, $options: 'i' } },
      { summary: { $regex: escapedQuery, $options: 'i' } },
      { organizationName: { $regex: escapedQuery, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 12));

  const sortSpec: Record<string, 1 | -1> =
    sort === 'popular' ? { submissionsCount: -1, createdAt: -1 } : { createdAt: -1 };

  let items = await Bounty.find(filter).sort(sortSpec).lean();

  const minReward = req.query.minReward ? Number(req.query.minReward) : undefined;
  const maxReward = req.query.maxReward ? Number(req.query.maxReward) : undefined;
  if (minReward !== undefined || maxReward !== undefined) {
    items = items.filter((b) => {
      const val = Number.parseFloat(b.maxRewardEth) || 0;
      if (minReward !== undefined && val < minReward) return false;
      if (maxReward !== undefined && val > maxReward) return false;
      return true;
    });
  }

  if (sort === 'highest') {
    items.sort(
      (a, b) => (Number.parseFloat(b.maxRewardEth) || 0) - (Number.parseFloat(a.maxRewardEth) || 0),
    );
  }

  const total = items.length;
  const paged = items.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  res.status(200).json({
    success: true,
    data: paged,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
});

export const getBountyById = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const bounty = await Bounty.findById(req.params.id).lean();
  if (!bounty) {
    throw new ApiError(404, 'Bounty program not found');
  }
  res.status(200).json({ success: true, data: bounty });
});

export const createBounty = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();

  const org = await Organization.findOne({ ownerUserId: req.auth?.userId }).lean();
  const requestedOrgAddress = req.body.organizationAddress?.toLowerCase();
  const boundAddress = req.auth?.walletAddress?.toLowerCase() ?? org?.walletAddress;
  if (
    requestedOrgAddress &&
    boundAddress &&
    boundAddress !== '0x0000000000000000000000000000000000000000' &&
    requestedOrgAddress !== boundAddress
  ) {
    throw new ApiError(403, 'Provided organizationAddress does not match your account wallet');
  }
  const orgAddress =
    boundAddress && boundAddress !== '0x0000000000000000000000000000000000000000'
      ? boundAddress
      : requestedOrgAddress;

  if (!orgAddress) {
    throw new ApiError(400, 'An organization walletAddress is required to create a bounty');
  }

  const scopeHash = computeReportDigestBytes32(
    JSON.stringify({
      scopeAssets: req.body.scopeAssets,
      outOfScope: req.body.outOfScope,
    }),
  );
  const metadataHash = computeReportDigestBytes32(
    JSON.stringify({
      title: req.body.title,
      summary: req.body.summary,
      targetAsset: req.body.targetAsset,
    }),
  );

  const created = await Bounty.create({
    ...req.body,
    organizationId: org?._id,
    organizationUserId: req.auth?.userId,
    organizationAddress: orgAddress,
    deadline: new Date(req.body.deadline),
    scopeHash,
    metadataHash,
  });

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'BOUNTY_CREATE',
    resourceType: 'Bounty',
    resourceId: String(created._id),
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, data: created });
});

export const updateBounty = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const bounty = await Bounty.findById(req.params.id);
  if (!bounty) {
    throw new ApiError(404, 'Bounty program not found');
  }

  if (
    req.auth?.role !== 'admin' &&
    String(bounty.organizationUserId) !== String(req.auth?.userId)
  ) {
    throw new ApiError(403, 'Only the owning organization can update this bounty');
  }

  if (bounty.status === 'cancelled' || bounty.status === 'completed') {
    throw new ApiError(400, 'Cannot modify a cancelled or completed bounty program');
  }

  if (req.body.summary !== undefined) bounty.summary = req.body.summary;
  if (req.body.scopeAssets !== undefined) bounty.scopeAssets = req.body.scopeAssets;
  if (req.body.outOfScope !== undefined) bounty.outOfScope = req.body.outOfScope;
  if (req.body.status !== undefined) bounty.status = req.body.status;
  if (req.body.deadline !== undefined) bounty.deadline = new Date(req.body.deadline);
  if (req.body.submissionRequirements !== undefined)
    bounty.submissionRequirements = req.body.submissionRequirements;
  if (req.body.rulesAndEligibility !== undefined)
    bounty.rulesAndEligibility = req.body.rulesAndEligibility;

  bounty.scopeHash = computeReportDigestBytes32(
    JSON.stringify({
      scopeAssets: bounty.scopeAssets,
      outOfScope: bounty.outOfScope,
    }),
  );

  await bounty.save();

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'BOUNTY_UPDATE',
    resourceType: 'Bounty',
    resourceId: String(bounty._id),
    ipAddress: req.ip,
  });

  res.status(200).json({ success: true, data: bounty });
});
