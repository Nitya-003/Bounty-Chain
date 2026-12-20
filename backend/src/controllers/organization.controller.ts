import { Request, Response } from 'express';
import { z } from 'zod';
import { assertDatabaseConnected } from '../db/mongoose';
import { Bounty } from '../models/Bounty';
import { Organization } from '../models/Organization';
import { Reward } from '../models/Reward';
import { Submission } from '../models/Submission';
import { recordAuditLog } from '../services/audit.service';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

const ethAddressRegex = /^0x[a-fA-F0-9]{40}$/;

export const createOrganizationSchema = {
  body: z.object({
    name: z.string().min(2).max(120),
    walletAddress: z.string().regex(ethAddressRegex, 'Invalid Ethereum address'),
    website: z.string().url().optional(),
    securityEmail: z.string().email(),
    description: z.string().min(10).max(3000),
  }),
};

export const updateOrganizationSchema = {
  body: z.object({
    name: z.string().min(2).max(120).optional(),
    walletAddress: z.string().regex(ethAddressRegex).optional(),
    website: z.string().url().optional(),
    securityEmail: z.string().email().optional(),
    description: z.string().min(10).max(3000).optional(),
  }),
};

export const createOrganizationProfile = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const existing = await Organization.findOne({ ownerUserId: req.auth?.userId }).lean();
  if (existing) {
    throw new ApiError(409, 'Organization profile already exists for this account');
  }

  const slugBase = req.body.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const org = await Organization.create({
    ownerUserId: req.auth?.userId,
    name: req.body.name,
    slug: `${slugBase || 'org'}-${Date.now().toString().slice(-5)}`,
    walletAddress: req.body.walletAddress.toLowerCase(),
    website: req.body.website,
    securityEmail: req.body.securityEmail.toLowerCase(),
    description: req.body.description,
  });

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'ORG_CREATE',
    resourceType: 'Organization',
    resourceId: String(org._id),
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, data: org });
});

export const getMyOrganization = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const org = await Organization.findOne({ ownerUserId: req.auth?.userId }).lean();
  if (!org) {
    throw new ApiError(404, 'Organization profile not found');
  }
  res.status(200).json({ success: true, data: org });
});

export const updateMyOrganization = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const updated = await Organization.findOneAndUpdate(
    { ownerUserId: req.auth?.userId },
    {
      ...req.body,
      ...(req.body.walletAddress ? { walletAddress: req.body.walletAddress.toLowerCase() } : {}),
    },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    throw new ApiError(404, 'Organization profile not found');
  }

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'ORG_UPDATE',
    resourceType: 'Organization',
    resourceId: String(updated._id),
    ipAddress: req.ip,
  });

  res.status(200).json({ success: true, data: updated });
});

export const getOrganizationDashboard = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const org = await Organization.findOne({ ownerUserId: req.auth?.userId }).lean();
  if (!org) {
    throw new ApiError(404, 'Organization profile not found');
  }

  const bounties = await Bounty.find({ organizationId: org._id }).lean();
  const bountyIds = bounties.map((b) => b._id);

  const [totalSubmissions, pendingSubmissions, verifiedRewards] = await Promise.all([
    Submission.countDocuments({ bountyId: { $in: bountyIds } }),
    Submission.countDocuments({
      bountyId: { $in: bountyIds },
      status: { $in: ['pending', 'under_review'] },
    }),
    Reward.find({ organizationId: org._id, verifiedOnChain: true }).lean(),
  ]);

  const totalEscrowEth = bounties.reduce(
    (sum, b) => sum + (Number.parseFloat(b.escrowBalanceEth) || 0),
    0,
  );
  const totalDistributedEth = verifiedRewards.reduce(
    (sum, r) => sum + (Number.parseFloat(r.amountEth) || 0),
    0,
  );

  res.status(200).json({
    success: true,
    data: {
      organization: org,
      metrics: {
        totalCampaigns: bounties.length,
        activeCampaigns: bounties.filter((b) => b.status === 'active').length,
        totalEscrowEth: totalEscrowEth.toFixed(4),
        totalDistributedEth: totalDistributedEth.toFixed(4),
        totalSubmissions,
        pendingSubmissions,
      },
    },
  });
});

export const getOrganizationBounties = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const org = await Organization.findOne({ ownerUserId: req.auth?.userId }).lean();
  if (!org) {
    throw new ApiError(404, 'Organization profile not found');
  }

  const bounties = await Bounty.find({ organizationId: org._id }).sort({ createdAt: -1 }).lean();
  res.status(200).json({ success: true, data: bounties });
});

export const getOrganizationById = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const org = await Organization.findById(req.params.id).lean();
  if (!org) {
    throw new ApiError(404, 'Organization not found');
  }
  res.status(200).json({ success: true, data: org });
});
