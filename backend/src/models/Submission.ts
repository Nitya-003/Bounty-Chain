import { Document, Schema, Types, model } from 'mongoose';

export type SubmissionSeverity = 'low' | 'medium' | 'high' | 'critical';
export type SubmissionStatus =
  'pending' | 'under_review' | 'accepted' | 'rejected' | 'paid' | 'disputed';

export type ReportLifecycleState = 'active_encrypted' | 'archived_encrypted' | 'purged';

export interface ISubmissionMilestone {
  index: number;
  title: string;
  percentage: number;
  amountWei: string;
  released: boolean;
  txHash?: string;
  releasedAt?: Date;
}

export interface IRetentionPolicy {
  retentionDays: number;
  expiresAt: Date;
  lifecycleState: ReportLifecycleState;
  archivedAt?: Date;
  purgedAt?: Date;
}

export interface ISubmission extends Document {
  bountyId: Types.ObjectId;
  organizationId?: Types.ObjectId;
  onChainBountyId?: number;
  onChainSubmissionId?: number;
  researcherUserId?: Types.ObjectId;
  researcherAddress: string;
  researcherHandle?: string;
  category: string;
  claimedSeverity: SubmissionSeverity;
  confirmedSeverity?: SubmissionSeverity;
  reportHash: string;
  metadataHash: string;
  encryptedEnvelopeHash: string;
  vaultObjectKey?: string;
  ipfsCid?: string;
  organizationKeyFingerprint: string;
  researcherKeyFingerprint: string;
  attachmentsCount: number;
  status: SubmissionStatus;
  agreedRewardWei: string;
  paidRewardWei: string;
  milestones: ISubmissionMilestone[];
  retentionPolicy: IRetentionPolicy;
  reviewNotes?: string;
  payoutTxHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

const milestoneSchema = new Schema<ISubmissionMilestone>(
  {
    index: { type: Number, required: true },
    title: { type: String, required: true },
    percentage: { type: Number, required: true, min: 1, max: 100 },
    amountWei: { type: String, required: true },
    released: { type: Boolean, default: false },
    txHash: { type: String },
    releasedAt: { type: Date },
  },
  { _id: false },
);

const retentionPolicySchema = new Schema<IRetentionPolicy>(
  {
    retentionDays: { type: Number, required: true, default: 365 },
    expiresAt: { type: Date, required: true },
    lifecycleState: {
      type: String,
      enum: ['active_encrypted', 'archived_encrypted', 'purged'],
      default: 'active_encrypted',
    },
    archivedAt: { type: Date },
    purgedAt: { type: Date },
  },
  { _id: false },
);

/**
 * MongoDB stores ONLY non-sensitive metadata and encrypted storage references.
 * Confidential vulnerability payloads, PoCs, and attachments remain client-encrypted
 * inside the access-controlled vault / IPFS and are never stored in plaintext.
 */
const submissionSchema = new Schema<ISubmission>(
  {
    bountyId: { type: Schema.Types.ObjectId, ref: 'Bounty', required: true, index: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', index: true },
    onChainBountyId: { type: Number, index: true },
    onChainSubmissionId: { type: Number, index: true },
    researcherUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    researcherAddress: { type: String, required: true, lowercase: true, trim: true, index: true },
    researcherHandle: { type: String, trim: true },
    category: { type: String, required: true, trim: true },
    claimedSeverity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      required: true,
    },
    confirmedSeverity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
    },
    reportHash: { type: String, required: true, unique: true },
    metadataHash: { type: String, required: true },
    encryptedEnvelopeHash: { type: String, required: true },
    vaultObjectKey: { type: String, trim: true },
    ipfsCid: { type: String, trim: true },
    organizationKeyFingerprint: { type: String, required: true },
    researcherKeyFingerprint: { type: String, required: true },
    attachmentsCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['pending', 'under_review', 'accepted', 'rejected', 'paid', 'disputed'],
      default: 'pending',
      index: true,
    },
    agreedRewardWei: { type: String, default: '0' },
    paidRewardWei: { type: String, default: '0' },
    milestones: { type: [milestoneSchema], default: [] },
    retentionPolicy: { type: retentionPolicySchema, required: true },
    reviewNotes: { type: String, maxlength: 2000 },
    payoutTxHash: { type: String, trim: true },
  },
  { timestamps: true },
);

export const Submission = model<ISubmission>('Submission', submissionSchema);
