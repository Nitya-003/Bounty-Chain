import { Document, Schema, Types, model } from 'mongoose';

export type DisputeStatus =
  | 'open'
  | 'under_arbitration'
  | 'resolved_for_researcher'
  | 'resolved_for_organization'
  | 'dismissed';

export interface IDispute extends Document {
  onChainDisputeId?: number;
  submissionId: Types.ObjectId;
  bountyId: Types.ObjectId;
  initiatorUserId: Types.ObjectId;
  initiatorAddress?: string;
  reason: string;
  evidenceHash: string;
  status: DisputeStatus;
  resolutionNotes?: string;
  resolutionHash?: string;
  awardedWei?: string;
  txHash?: string;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const disputeSchema = new Schema<IDispute>(
  {
    onChainDisputeId: { type: Number, index: true },
    submissionId: { type: Schema.Types.ObjectId, ref: 'Submission', required: true, index: true },
    bountyId: { type: Schema.Types.ObjectId, ref: 'Bounty', required: true, index: true },
    initiatorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    initiatorAddress: { type: String, lowercase: true, trim: true },
    reason: { type: String, required: true, maxlength: 4000 },
    evidenceHash: { type: String, required: true },
    status: {
      type: String,
      enum: [
        'open',
        'under_arbitration',
        'resolved_for_researcher',
        'resolved_for_organization',
        'dismissed',
      ],
      default: 'open',
      index: true,
    },
    resolutionNotes: { type: String, maxlength: 4000 },
    resolutionHash: { type: String },
    awardedWei: { type: String },
    txHash: { type: String, lowercase: true, trim: true },
    resolvedAt: { type: Date },
  },
  { timestamps: true },
);

export const Dispute = model<IDispute>('Dispute', disputeSchema);
