import { Document, Schema, Types, model } from 'mongoose';

export interface IReward extends Document {
  submissionId: Types.ObjectId;
  bountyId: Types.ObjectId;
  organizationId?: Types.ObjectId;
  researcherUserId?: Types.ObjectId;
  researcherAddress: string;
  amountWei: string;
  amountEth: string;
  paymentType: 'full' | 'partial' | 'milestone' | 'dispute';
  milestoneIndex?: number;
  status: 'pending' | 'verified' | 'failed';
  txHash?: string;
  verifiedOnChain: boolean;
  blockNumber?: number;
  createdAt: Date;
  updatedAt: Date;
}

const rewardSchema = new Schema<IReward>(
  {
    submissionId: { type: Schema.Types.ObjectId, ref: 'Submission', required: true, index: true },
    bountyId: { type: Schema.Types.ObjectId, ref: 'Bounty', required: true, index: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', index: true },
    researcherUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    researcherAddress: { type: String, required: true, lowercase: true, trim: true, index: true },
    amountWei: { type: String, required: true },
    amountEth: { type: String, required: true },
    paymentType: {
      type: String,
      enum: ['full', 'partial', 'milestone', 'dispute'],
      required: true,
    },
    milestoneIndex: { type: Number },
    status: {
      type: String,
      enum: ['pending', 'verified', 'failed'],
      default: 'pending',
      index: true,
    },
    txHash: { type: String, lowercase: true, trim: true, index: true },
    verifiedOnChain: { type: Boolean, default: false },
    blockNumber: { type: Number },
  },
  { timestamps: true },
);

export const Reward = model<IReward>('Reward', rewardSchema);
