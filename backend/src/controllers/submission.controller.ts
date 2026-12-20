import { formatEther, parseEther } from 'ethers';
import { Request, Response } from 'express';
import { z } from 'zod';
import { assertDatabaseConnected } from '../db/mongoose';
import { AuditLog } from '../models/AuditLog';
import { Bounty } from '../models/Bounty';
import { Organization } from '../models/Organization';
import { Reputation } from '../models/Reputation';
import { Reward } from '../models/Reward';
import { Submission, SubmissionSeverity } from '../models/Submission';
import { User } from '../models/User';
import { recordAuditLog } from '../services/audit.service';
import { computeReportDigestBytes32, HybridEncryptedEnvelope } from '../services/crypto.service';
import {
  isIpfsConfigured,
  pinEncryptedPayloadToIpfs,
  unpinEncryptedPayloadFromIpfs,
} from '../services/ipfs.service';
import { createNotification } from '../services/notification.service';
import {
  buildValidatedPercentageMilestones,
  deriveVerifiedAchievements,
  POINTS_BY_SEVERITY,
} from '../services/reputation.service';
import {
  purgeEncryptedEnvelopeFromVault,
  readEncryptedEnvelopeFromVault,
  storeEncryptedEnvelopeInVault,
} from '../services/vault.service';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

const ethAddressRegex = /^0x[a-fA-F0-9]{40}$/;
const sha256Hex64Regex = /^[0-9a-f]{64}$/;
const bytes32Regex = /^0x[0-9a-fA-F]{64}$/;

const encryptedEnvelopeSchema = z.object({
  version: z.literal('bountychain-e2ee-v1'),
  cipher: z.literal('AES-256-GCM'),
  keyWrapAlgorithm: z.literal('RSA-OAEP-SHA256'),
  iv: z.string().min(12),
  aad: z.string().min(4),
  ciphertextWithTag: z.string().min(24),
  wrappedKeys: z.object({
    organization: z.string().min(32),
    researcher: z.string().min(32),
  }),
  recipientFingerprints: z.object({
    organization: z.string().regex(sha256Hex64Regex, 'Invalid org key fingerprint'),
    researcher: z.string().regex(sha256Hex64Regex, 'Invalid researcher key fingerprint'),
  }),
});

/**
 * Rejects any plaintext report fields so confidential payloads can never enter backend or MongoDB unencrypted.
 */
export const createSubmissionSchema = {
  body: z
    .object({
      bountyId: z.string().min(1),
      researcherAddress: z.string().regex(ethAddressRegex, 'Invalid researcher address').optional(),
      category: z.string().min(2).max(80),
      severity: z.enum(['low', 'medium', 'high', 'critical']),
      reportHash: z.string().regex(bytes32Regex, 'Invalid SHA-256 reportHash commitment'),
      attachmentsCount: z.number().int().min(0).max(5).default(0),
      retentionDays: z.number().int().min(7).max(3650).default(365),
      encryptedEnvelope: encryptedEnvelopeSchema,
      pinToIpfs: z.boolean().default(false),
      onChainSubmissionId: z.number().int().positive().optional(),
    })
    .strict(),
};

export const reviewSubmissionSchema = {
  params: z.object({ id: z.string().min(1) }),
  body: z.object({
    status: z.enum(['under_review', 'accepted', 'rejected']),
    confirmedSeverity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
    agreedRewardWei: z.string().regex(/^\d+$/).optional(),
    reviewNotes: z.string().max(2000).optional(),
    milestones: z
      .array(
        z.object({
          title: z.string().min(2).max(120),
          percentage: z.number().int().min(1).max(100),
        }),
      )
      .optional(),
  }),
};

export const updateMilestoneSchema = {
  params: z.object({
    id: z.string().min(1),
    index: z.coerce.number().int().nonnegative(),
  }),
  body: z.object({
    released: z.boolean(),
    txHash: z
      .string()
      .regex(/^0x[a-fA-F0-9]{64}$/)
      .optional(),
  }),
};

export const updateRetentionSchema = {
  params: z.object({ id: z.string().min(1) }),
  body: z.object({
    retentionDays: z.number().int().min(1).max(3650).optional(),
    lifecycleState: z.enum(['active_encrypted', 'archived_encrypted', 'purged']).optional(),
  }),
};

export const createSubmission = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const {
    bountyId,
    researcherAddress,
    category,
    severity,
    reportHash,
    attachmentsCount,
    retentionDays,
    encryptedEnvelope,
    pinToIpfs,
    onChainSubmissionId,
  } = req.body as {
    bountyId: string;
    researcherAddress?: string;
    category: string;
    severity: SubmissionSeverity;
    reportHash: string;
    attachmentsCount: number;
    retentionDays: number;
    encryptedEnvelope: HybridEncryptedEnvelope;
    pinToIpfs: boolean;
    onChainSubmissionId?: number;
  };

  const bounty = await Bounty.findById(bountyId);
  if (!bounty) {
    throw new ApiError(404, 'Target bounty program does not exist');
  }
  if (bounty.status !== 'active') {
    throw new ApiError(400, 'Target bounty program is not accepting submissions');
  }

  if (
    researcherAddress &&
    req.auth?.walletAddress &&
    researcherAddress.toLowerCase() !== req.auth.walletAddress.toLowerCase()
  ) {
    throw new ApiError(403, 'Provided researcherAddress does not match your authenticated wallet');
  }

  const effectiveAddress = (req.auth?.walletAddress ?? researcherAddress ?? '').toLowerCase();
  if (!ethAddressRegex.test(effectiveAddress)) {
    throw new ApiError(400, 'A valid researcher Ethereum address is required');
  }

  // Verify the envelope targets the bounty owner's registered encryption fingerprint when available
  let expectedOrgFingerprint: string | undefined;
  if (bounty.organizationId) {
    const org = await Organization.findById(bounty.organizationId).lean();
    expectedOrgFingerprint = org?.encryptionKeyFingerprint;
  }
  if (!expectedOrgFingerprint && bounty.organizationUserId) {
    const orgOwner = await User.findById(bounty.organizationUserId).lean();
    expectedOrgFingerprint = orgOwner?.encryptionKeyFingerprint;
  }
  if (
    expectedOrgFingerprint &&
    encryptedEnvelope.recipientFingerprints.organization !== expectedOrgFingerprint
  ) {
    throw new ApiError(
      400,
      'Encrypted envelope organization key fingerprint does not match target organization key',
    );
  }

  const existing = await Submission.findOne({ reportHash }).lean();
  if (existing) {
    throw new ApiError(409, 'A submission with this report digest already exists');
  }

  const metadataHash = computeReportDigestBytes32(
    JSON.stringify({ bountyId, category, severity, researcherAddress: effectiveAddress }),
  );

  // Store ONLY opaque encrypted envelope in access-controlled vault (never plaintext in MongoDB)
  const { vaultObjectKey, encryptedEnvelopeHash } =
    await storeEncryptedEnvelopeInVault(encryptedEnvelope);

  let ipfsCid: string | undefined;
  let submission;
  try {
    if (pinToIpfs) {
      if (!isIpfsConfigured()) {
        throw new ApiError(503, 'IPFS pinning requested, but no IPFS provider is configured');
      }
      const pinned = await pinEncryptedPayloadToIpfs(
        encryptedEnvelope as unknown as Record<string, unknown>,
        reportHash.slice(2, 14),
      );
      ipfsCid = pinned.cid;
    }

    const expiresAt = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000);

    submission = await Submission.create({
      bountyId: bounty._id,
      organizationId: bounty.organizationId,
      onChainBountyId: bounty.onChainBountyId,
      onChainSubmissionId,
      researcherUserId: req.auth?.userId,
      researcherAddress: effectiveAddress,
      researcherHandle: req.auth?.handle,
      category,
      claimedSeverity: severity,
      reportHash,
      metadataHash,
      encryptedEnvelopeHash,
      vaultObjectKey,
      ipfsCid,
      organizationKeyFingerprint: encryptedEnvelope.recipientFingerprints.organization,
      researcherKeyFingerprint: encryptedEnvelope.recipientFingerprints.researcher,
      attachmentsCount,
      status: 'pending',
      retentionPolicy: {
        retentionDays,
        expiresAt,
        lifecycleState: 'active_encrypted',
      },
    });
  } catch (err) {
    await purgeEncryptedEnvelopeFromVault(vaultObjectKey).catch(() => {});
    if (ipfsCid) {
      await unpinEncryptedPayloadFromIpfs(ipfsCid);
    }
    throw err;
  }

  await Bounty.updateOne({ _id: bounty._id }, { $inc: { submissionsCount: 1 } });

  await createNotification({
    userId: bounty.organizationUserId,
    type: 'submission',
    title: 'New Encrypted Vulnerability Report',
    message: `A ${severity} severity ${category} report was sealed and submitted to ${bounty.title}.`,
    metadata: { bountyId: String(bounty._id), submissionId: String(submission._id) },
  });

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'SUBMISSION_CREATE',
    resourceType: 'Submission',
    resourceId: String(submission._id),
    ipAddress: req.ip,
    metadata: { bountyId: String(bounty._id), reportHash, encryptedEnvelopeHash },
  });

  res.status(201).json({
    success: true,
    data: {
      id: submission._id,
      bountyId: submission.bountyId,
      researcherAddress: submission.researcherAddress,
      category: submission.category,
      claimedSeverity: submission.claimedSeverity,
      reportHash: submission.reportHash,
      metadataHash: submission.metadataHash,
      encryptedEnvelopeHash: submission.encryptedEnvelopeHash,
      ipfsCid: submission.ipfsCid,
      status: submission.status,
      retentionPolicy: submission.retentionPolicy,
      createdAt: submission.createdAt,
    },
  });
});

export const getMySubmissions = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const submissions = await Submission.find({ researcherUserId: req.auth?.userId })
    .select('-vaultObjectKey')
    .sort({ createdAt: -1 })
    .lean();
  res.status(200).json({ success: true, data: submissions });
});

export const getOrganizationSubmissions = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const org = await Organization.findOne({ ownerUserId: req.auth?.userId }).lean();
  const bounties = await Bounty.find(
    org
      ? { $or: [{ organizationId: org._id }, { organizationUserId: req.auth?.userId }] }
      : { organizationUserId: req.auth?.userId },
  )
    .select('_id')
    .lean();

  const bountyIds = bounties.map((b) => b._id);
  const submissions = await Submission.find({ bountyId: { $in: bountyIds } })
    .select('-vaultObjectKey')
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({ success: true, data: submissions });
});

/**
 * Retrieves the client-encrypted envelope strictly for the submitting researcher or owning organization.
 * Decryption happens client-side using the recipient's private key. All access attempts are audit-logged.
 */
export const getEncryptedSubmissionAuthorized = asyncHandler(
  async (req: Request, res: Response) => {
    assertDatabaseConnected();
    const submission = await Submission.findById(req.params.id).lean();
    if (!submission) {
      throw new ApiError(404, 'Submission not found');
    }

    const bounty = await Bounty.findById(submission.bountyId).lean();
    const isResearcherOwner = String(submission.researcherUserId) === String(req.auth?.userId);
    const isOrgOwner =
      Boolean(bounty) && String(bounty?.organizationUserId) === String(req.auth?.userId);

    if (!isResearcherOwner && !isOrgOwner) {
      await recordAuditLog({
        actorUserId: req.auth?.userId,
        actorRole: req.auth?.role,
        action: 'SUBMISSION_ACCESS_DENIED',
        resourceType: 'Submission',
        resourceId: String(submission._id),
        ipAddress: req.ip,
      });
      throw new ApiError(403, 'Not authorized to access this encrypted vulnerability report');
    }

    if (submission.retentionPolicy?.lifecycleState === 'purged' || !submission.vaultObjectKey) {
      throw new ApiError(410, 'Encrypted report payload has been purged per retention policy');
    }

    const encryptedEnvelope = await readEncryptedEnvelopeFromVault(submission.vaultObjectKey);

    await recordAuditLog({
      actorUserId: req.auth?.userId,
      actorRole: req.auth?.role,
      action: 'SUBMISSION_ACCESS_GRANTED',
      resourceType: 'Submission',
      resourceId: String(submission._id),
      ipAddress: req.ip,
      metadata: { recipientRole: isOrgOwner ? 'organization' : 'researcher' },
    });

    res.status(200).json({
      success: true,
      data: {
        id: submission._id,
        bountyId: submission.bountyId,
        recipientRole: isOrgOwner ? 'organization' : 'researcher',
        reportHash: submission.reportHash,
        encryptedEnvelopeHash: submission.encryptedEnvelopeHash,
        ipfsCid: submission.ipfsCid,
        status: submission.status,
        retentionPolicy: submission.retentionPolicy,
        encryptedEnvelope,
      },
    });
  },
);

export const getSubmissionAccessLogs = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const submission = await Submission.findById(req.params.id).lean();
  if (!submission) {
    throw new ApiError(404, 'Submission not found');
  }

  const bounty = await Bounty.findById(submission.bountyId).lean();
  const isResearcherOwner = String(submission.researcherUserId) === String(req.auth?.userId);
  const isOrgOwner =
    Boolean(bounty) && String(bounty?.organizationUserId) === String(req.auth?.userId);
  const isAdmin = req.auth?.role === 'admin';

  if (!isResearcherOwner && !isOrgOwner && !isAdmin) {
    throw new ApiError(403, 'Not authorized to view access logs for this submission');
  }

  const logQuery = AuditLog.find({
    resourceType: 'Submission',
    resourceId: String(submission._id),
  })
    .sort({ createdAt: -1 })
    .limit(50);

  if (!isAdmin) {
    logQuery.select('-ipAddress');
  }

  const logs = await logQuery.lean();

  res.status(200).json({ success: true, data: logs });
});

export const updateSubmissionRetention = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const submission = await Submission.findById(req.params.id);
  if (!submission) {
    throw new ApiError(404, 'Submission not found');
  }

  const bounty = await Bounty.findById(submission.bountyId).lean();
  if (
    req.auth?.role !== 'admin' &&
    String(bounty?.organizationUserId) !== String(req.auth?.userId)
  ) {
    throw new ApiError(403, 'Only the owning organization or admin can update retention policy');
  }

  if (req.body.retentionDays !== undefined) {
    submission.retentionPolicy.retentionDays = req.body.retentionDays;
    submission.retentionPolicy.expiresAt = new Date(
      submission.createdAt.getTime() + req.body.retentionDays * 24 * 60 * 60 * 1000,
    );
  }

  if (req.body.lifecycleState === 'archived_encrypted') {
    submission.retentionPolicy.lifecycleState = 'archived_encrypted';
    submission.retentionPolicy.archivedAt = new Date();
  } else if (req.body.lifecycleState === 'purged') {
    if (submission.vaultObjectKey) {
      await purgeEncryptedEnvelopeFromVault(submission.vaultObjectKey);
      submission.vaultObjectKey = undefined;
    }
    if (submission.ipfsCid) {
      await unpinEncryptedPayloadFromIpfs(submission.ipfsCid);
      submission.ipfsCid = undefined;
    }
    submission.retentionPolicy.lifecycleState = 'purged';
    submission.retentionPolicy.purgedAt = new Date();
  }

  await submission.save();

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'SUBMISSION_RETENTION_UPDATE',
    resourceType: 'Submission',
    resourceId: String(submission._id),
    ipAddress: req.ip,
    metadata: { lifecycleState: submission.retentionPolicy.lifecycleState },
  });

  res.status(200).json({ success: true, data: submission });
});

export const purgeExpiredSubmissions = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const now = new Date();
  const expired = await Submission.find({
    'retentionPolicy.expiresAt': { $lte: now },
    'retentionPolicy.lifecycleState': { $ne: 'purged' },
  });

  let purgedCount = 0;
  for (const sub of expired) {
    if (sub.vaultObjectKey) {
      await purgeEncryptedEnvelopeFromVault(sub.vaultObjectKey);
      sub.vaultObjectKey = undefined;
    }
    sub.retentionPolicy.lifecycleState = 'purged';
    sub.retentionPolicy.purgedAt = now;
    await sub.save();
    purgedCount += 1;
  }

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'SUBMISSION_RETENTION_PURGE_BATCH',
    resourceType: 'Submission',
    ipAddress: req.ip,
    metadata: { purgedCount },
  });

  res.status(200).json({ success: true, data: { purgedCount } });
});

export const reviewSubmission = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const submission = await Submission.findById(req.params.id);
  if (!submission) {
    throw new ApiError(404, 'Submission not found');
  }

  const bounty = await Bounty.findById(submission.bountyId);
  if (!bounty) {
    throw new ApiError(404, 'Parent bounty not found');
  }

  if (
    req.auth?.role !== 'admin' &&
    String(bounty.organizationUserId) !== String(req.auth?.userId)
  ) {
    throw new ApiError(403, 'Only the owning organization can review this submission');
  }

  if (submission.status === 'paid') {
    throw new ApiError(400, 'Submission is already paid and cannot be re-triaged');
  }

  const { status, confirmedSeverity, agreedRewardWei, reviewNotes, milestones } = req.body;
  const previousStatus = submission.status;
  submission.status = status;
  if (reviewNotes !== undefined) submission.reviewNotes = reviewNotes;

  if (status === 'accepted') {
    const finalSeverity: SubmissionSeverity = confirmedSeverity ?? submission.claimedSeverity;
    submission.confirmedSeverity = finalSeverity;

    if (agreedRewardWei) {
      const agreedWei = BigInt(agreedRewardWei);
      const maxRewardWei = parseEther(bounty.maxRewardEth || '0');
      if (maxRewardWei > 0n && agreedWei > maxRewardWei) {
        throw new ApiError(400, 'Agreed reward exceeds bounty maxRewardEth');
      }
      const escrowWei = parseEther(bounty.escrowBalanceEth || '0');
      if (escrowWei > 0n && agreedWei > escrowWei) {
        throw new ApiError(400, 'Agreed reward exceeds deposited bounty escrow balance');
      }
      submission.agreedRewardWei = agreedRewardWei;
    }

    if (Array.isArray(milestones) && milestones.length > 0) {
      if (submission.milestones.length > 0) {
        throw new ApiError(409, 'Milestone plan already exists for this submission');
      }
      submission.milestones = buildValidatedPercentageMilestones(
        submission.agreedRewardWei,
        milestones,
      );
    }

    if (previousStatus !== 'accepted' && submission.researcherUserId) {
      const points = POINTS_BY_SEVERITY[finalSeverity];
      const rep = await Reputation.findOneAndUpdate(
        { userId: submission.researcherUserId },
        {
          $inc: {
            points,
            acceptedReports: 1,
            [`${finalSeverity}Count`]: 1,
          },
          $setOnInsert: {
            walletAddress: submission.researcherAddress,
            handle: submission.researcherHandle ?? 'researcher',
          },
        },
        { upsert: true, new: true },
      );

      rep.achievements = deriveVerifiedAchievements({
        acceptedReports: rep.acceptedReports,
        criticalCount: rep.criticalCount,
        completedMilestones: rep.completedMilestones,
        totalRewardsWei: rep.totalRewardsWei,
        existing: rep.achievements,
      });
      await rep.save();
    }
  } else if (
    status === 'rejected' &&
    previousStatus !== 'rejected' &&
    submission.researcherUserId
  ) {
    await Reputation.updateOne(
      { userId: submission.researcherUserId },
      {
        $inc: { rejectedReports: 1 },
        $setOnInsert: {
          walletAddress: submission.researcherAddress,
          handle: submission.researcherHandle ?? 'researcher',
        },
      },
      { upsert: true },
    );
  }

  await submission.save();

  await createNotification({
    userId: submission.researcherUserId,
    type: 'triage',
    title: `Submission ${status.replace('_', ' ')}`,
    message: `Your report for ${bounty.title} was updated to ${status}.`,
    metadata: { submissionId: String(submission._id) },
  });

  await recordAuditLog({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'SUBMISSION_REVIEW',
    resourceType: 'Submission',
    resourceId: String(submission._id),
    ipAddress: req.ip,
    metadata: { previousStatus, newStatus: status },
  });

  res.status(200).json({ success: true, data: submission });
});

export const updateSubmissionMilestone = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const submission = await Submission.findById(req.params.id);
  if (!submission) {
    throw new ApiError(404, 'Submission not found');
  }

  const bounty = await Bounty.findById(submission.bountyId);
  if (
    !bounty ||
    (req.auth?.role !== 'admin' && String(bounty.organizationUserId) !== String(req.auth?.userId))
  ) {
    throw new ApiError(403, 'Not authorized to update milestone status');
  }

  const index = Number(req.params.index);
  const milestone = submission.milestones[index];
  if (!milestone) {
    throw new ApiError(404, 'Milestone index not found');
  }
  if (milestone.released && req.body.released) {
    throw new ApiError(409, 'Milestone already marked as released');
  }

  milestone.released = req.body.released;
  milestone.txHash = req.body.txHash;
  milestone.releasedAt = req.body.released ? new Date() : undefined;

  if (req.body.released) {
    const paidSum = submission.milestones
      .filter((m) => m.released)
      .reduce((acc, m) => acc + BigInt(m.amountWei), 0n);

    if (paidSum > BigInt(submission.agreedRewardWei || '0')) {
      throw new ApiError(400, 'Milestone payout exceeds agreed submission reward');
    }

    submission.paidRewardWei = paidSum.toString();
    if (paidSum === BigInt(submission.agreedRewardWei || '0')) {
      submission.status = 'paid';
    }

    await Reward.create({
      submissionId: submission._id,
      bountyId: bounty._id,
      organizationId: bounty.organizationId,
      researcherUserId: submission.researcherUserId,
      researcherAddress: submission.researcherAddress,
      amountWei: milestone.amountWei,
      amountEth: Number(formatEther(BigInt(milestone.amountWei))).toFixed(4),
      paymentType: 'milestone',
      milestoneIndex: index,
      status: 'pending',
      txHash: req.body.txHash?.toLowerCase(),
      verifiedOnChain: false,
    });

    if (submission.researcherUserId) {
      const rep = await Reputation.findOne({ userId: submission.researcherUserId });
      if (rep) {
        rep.completedMilestones += 1;
        rep.totalRewardsWei = (
          BigInt(rep.totalRewardsWei || '0') + BigInt(milestone.amountWei)
        ).toString();
        if (submission.status === 'paid') {
          rep.paidReports += 1;
        }
        rep.achievements = deriveVerifiedAchievements({
          acceptedReports: rep.acceptedReports,
          criticalCount: rep.criticalCount,
          completedMilestones: rep.completedMilestones,
          totalRewardsWei: rep.totalRewardsWei,
          existing: rep.achievements,
        });
        await rep.save();
      }
    }
  }

  await submission.save();

  res.status(200).json({ success: true, data: submission });
});
