import { formatEther } from 'ethers';
import { Request, Response } from 'express';
import { z } from 'zod';
import { assertDatabaseConnected } from '../db/mongoose';
import { Reputation } from '../models/Reputation';
import { syncResearcherReputationFromChain } from '../services/blockchain.service';
import { computeRankTier } from '../services/reputation.service';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

export const rankingsQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
};

export const getRankings = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

  const [entries, total] = await Promise.all([
    Reputation.find()
      .sort({ points: -1, acceptedReports: -1, completedMilestones: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Reputation.countDocuments(),
  ]);

  const ranked = entries.map((item, idx) => ({
    rank: (page - 1) * limit + idx + 1,
    rankTier: computeRankTier(item.points),
    totalRewardsEth: Number(formatEther(BigInt(item.totalRewardsWei || '0'))).toFixed(4),
    ...item,
  }));

  res.status(200).json({
    success: true,
    data: ranked,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const getResearcherReputation = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const key = String(req.params.identifier);
  const isWallet = /^0x[a-fA-F0-9]{40}$/.test(key);

  if (isWallet) {
    await syncResearcherReputationFromChain(key);
  }

  const query = isWallet ? { walletAddress: key.toLowerCase() } : { userId: key };
  const rep = await Reputation.findOne(query).lean();
  if (!rep) {
    throw new ApiError(404, 'Researcher reputation record not found');
  }

  const higherCount = await Reputation.countDocuments({ points: { $gt: rep.points } });

  res.status(200).json({
    success: true,
    data: {
      ...rep,
      rank: higherCount + 1,
      rankTier: computeRankTier(rep.points),
      totalRewardsEth: Number(formatEther(BigInt(rep.totalRewardsWei || '0'))).toFixed(4),
    },
  });
});
