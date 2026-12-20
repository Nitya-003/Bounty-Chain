import { Request, Response } from 'express';
import { z } from 'zod';
import { assertDatabaseConnected } from '../db/mongoose';
import { Bounty } from '../models/Bounty';
import { Reward } from '../models/Reward';
import { Submission } from '../models/Submission';
import { Transaction } from '../models/Transaction';
import { recordAuditLog } from '../services/audit.service';
import { getOnChainEscrowInfo, verifyAndSyncTransaction } from '../services/blockchain.service';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

export const verifyTxSchema = {
  body: z.object({
    txHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/, 'Invalid Ethereum transaction hash'),
  }),
};

export const getRewardHistory = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();

  const filter: Record<string, unknown> = {};
  if (req.auth?.role === 'researcher') {
    filter.researcherUserId = req.auth.userId;
  } else if (req.auth?.role === 'organization') {
    const orgBounties = await Bounty.find({ organizationUserId: req.auth.userId })
      .select('_id')
      .lean();
    if (orgBounties.length === 0) {
      res.status(200).json({ success: true, data: [] });
      return;
    }
    filter.bountyId = { $in: orgBounties.map((b) => b._id) };
  } else if (req.auth?.role !== 'admin') {
    throw new ApiError(403, 'Insufficient permissions to view reward history');
  }

  const rewards = await Reward.find(filter).sort({ createdAt: -1 }).lean();
  res.status(200).json({ success: true, data: rewards });
});

export const getEscrowInfo = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const bounty = await Bounty.findById(req.params.bountyId).lean();
  if (!bounty) {
    throw new ApiError(404, 'Bounty program not found');
  }

  const onChain =
    bounty.onChainBountyId !== undefined
      ? await getOnChainEscrowInfo(bounty.onChainBountyId)
      : null;

  res.status(200).json({
    success: true,
    data: {
      bountyId: bounty._id,
      onChainBountyId: bounty.onChainBountyId,
      indexedEscrowEth: bounty.escrowBalanceEth,
      onChain,
    },
  });
});

export const verifyTransactionHash = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const verifiedTx = await verifyAndSyncTransaction(req.body.txHash);

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'TX_VERIFY',
    resourceType: 'Transaction',
    resourceId: String(verifiedTx._id),
    ipAddress: req.ip,
    metadata: { txHash: verifiedTx.txHash, status: verifiedTx.status },
  });

  res.status(200).json({ success: true, data: verifiedTx });
});

export const getTransactions = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const filter: Record<string, unknown> = {};

  if (req.auth?.role !== 'admin') {
    const conditions: Record<string, unknown>[] = [];
    if (req.auth?.walletAddress) {
      const normalized = req.auth.walletAddress.toLowerCase();
      conditions.push({ fromAddress: normalized }, { toAddress: normalized });
    }

    if (req.auth?.role === 'organization') {
      const orgBounties = await Bounty.find({
        organizationUserId: req.auth.userId,
        onChainBountyId: { $exists: true },
      })
        .select('onChainBountyId')
        .lean();
      const bountyIds = orgBounties
        .map((b) => b.onChainBountyId)
        .filter((id): id is number => id !== undefined);
      if (bountyIds.length > 0) {
        conditions.push({ onChainBountyId: { $in: bountyIds } });
      }
    } else if (req.auth?.role === 'researcher') {
      const mySubs = await Submission.find({
        researcherUserId: req.auth.userId,
        onChainSubmissionId: { $exists: true },
      })
        .select('onChainSubmissionId')
        .lean();
      const subIds = mySubs
        .map((s) => s.onChainSubmissionId)
        .filter((id): id is number => id !== undefined);
      if (subIds.length > 0) {
        conditions.push({ onChainSubmissionId: { $in: subIds } });
      }
    }

    if (conditions.length === 0) {
      res.status(200).json({ success: true, data: [] });
      return;
    }
    filter.$or = conditions;
  }

  const transactions = await Transaction.find(filter)
    .sort({ blockNumber: -1, createdAt: -1 })
    .lean();
  res.status(200).json({ success: true, data: transactions });
});
