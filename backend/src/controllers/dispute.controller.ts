import { Request, Response } from 'express';
import { z } from 'zod';
import { assertDatabaseConnected } from '../db/mongoose';
import { Bounty } from '../models/Bounty';
import { Dispute } from '../models/Dispute';
import { Submission } from '../models/Submission';
import { recordAuditLog } from '../services/audit.service';
import { computeReportDigestBytes32 } from '../services/crypto.service';
import { createNotification } from '../services/notification.service';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

export const createDisputeSchema = {
  body: z.object({
    submissionId: z.string().min(1),
    reason: z.string().min(15).max(4000),
    onChainDisputeId: z.number().int().positive().optional(),
  }),
};

export const resolveDisputeSchema = {
  params: z.object({ id: z.string().min(1) }),
  body: z.object({
    decision: z.enum(['resolved_for_researcher', 'resolved_for_organization', 'dismissed']),
    resolutionNotes: z.string().min(10).max(4000),
    awardedWei: z.string().regex(/^\d+$/).optional(),
    txHash: z
      .string()
      .regex(/^0x[a-fA-F0-9]{64}$/)
      .optional(),
  }),
};

export const raiseDispute = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const { submissionId, reason, onChainDisputeId } = req.body;

  const submission = await Submission.findById(submissionId);
  if (!submission) {
    throw new ApiError(404, 'Submission not found');
  }

  const bounty = await Bounty.findById(submission.bountyId);
  if (!bounty) {
    throw new ApiError(404, 'Bounty not found');
  }

  const isResearcher = String(submission.researcherUserId) === String(req.auth?.userId);
  const isOrg = String(bounty.organizationUserId) === String(req.auth?.userId);
  if (!isResearcher && !isOrg && req.auth?.role !== 'admin') {
    throw new ApiError(403, 'Only participating parties may raise a dispute');
  }

  if (submission.status === 'paid' || submission.status === 'pending') {
    throw new ApiError(
      400,
      `Cannot raise a dispute when submission status is ${submission.status}`,
    );
  }

  const evidenceHash = computeReportDigestBytes32(
    JSON.stringify({ submissionId, reason, actor: req.auth?.userId }),
  );

  const dispute = await Dispute.create({
    onChainDisputeId,
    submissionId: submission._id,
    bountyId: bounty._id,
    initiatorUserId: req.auth?.userId,
    initiatorAddress: req.auth?.walletAddress,
    reason,
    evidenceHash,
    status: 'open',
  });

  submission.status = 'disputed';
  await submission.save();

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'DISPUTE_RAISE',
    resourceType: 'Dispute',
    resourceId: String(dispute._id),
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, data: dispute });
});

export const listDisputes = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const filter: Record<string, unknown> = {};
  if (req.auth?.role !== 'admin') {
    const [orgBounties, researcherSubs] = await Promise.all([
      Bounty.find({ organizationUserId: req.auth?.userId }).select('_id').lean(),
      Submission.find({ researcherUserId: req.auth?.userId }).select('_id').lean(),
    ]);
    filter.$or = [
      { initiatorUserId: req.auth?.userId },
      ...(orgBounties.length > 0 ? [{ bountyId: { $in: orgBounties.map((b) => b._id) } }] : []),
      ...(researcherSubs.length > 0
        ? [{ submissionId: { $in: researcherSubs.map((s) => s._id) } }]
        : []),
    ];
  }

  const disputes = await Dispute.find(filter).sort({ createdAt: -1 }).lean();
  res.status(200).json({ success: true, data: disputes });
});

export const resolveDispute = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const dispute = await Dispute.findById(req.params.id);
  if (!dispute) {
    throw new ApiError(404, 'Dispute record not found');
  }
  if (dispute.status !== 'open' && dispute.status !== 'under_arbitration') {
    throw new ApiError(400, 'Dispute is already finalized');
  }

  const { decision, resolutionNotes, awardedWei, txHash } = req.body;
  dispute.status = decision;
  dispute.resolutionNotes = resolutionNotes;
  dispute.resolutionHash = computeReportDigestBytes32(
    JSON.stringify({ decision, resolutionNotes, awardedWei }),
  );
  dispute.awardedWei = awardedWei;
  dispute.txHash = txHash?.toLowerCase();
  dispute.resolvedAt = new Date();
  await dispute.save();

  const submission = await Submission.findById(dispute.submissionId);
  if (submission) {
    submission.status = decision === 'resolved_for_researcher' ? 'accepted' : 'rejected';
    if (awardedWei) submission.agreedRewardWei = awardedWei;
    await submission.save();

    await createNotification({
      userId: submission.researcherUserId,
      type: 'dispute',
      title: 'Dispute Arbitrated',
      message: `Dispute ${String(dispute._id)} finalized: ${decision.replace(/_/g, ' ')}.`,
      metadata: { disputeId: String(dispute._id) },
    });
  }

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'DISPUTE_RESOLVE',
    resourceType: 'Dispute',
    resourceId: String(dispute._id),
    ipAddress: req.ip,
    metadata: { decision },
  });

  res.status(200).json({ success: true, data: dispute });
});
