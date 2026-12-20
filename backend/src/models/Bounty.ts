import { Document, Schema, Types, model } from 'mongoose';

export type ProgramStatus = 'active' | 'paused' | 'cancelled' | 'completed';

export interface ISeverityTier {
  severity: 'low' | 'medium' | 'high' | 'critical';
  minEth: string;
  maxEth: string;
}

export interface IBounty extends Document {
  onChainBountyId?: number;
  organizationId?: Types.ObjectId;
  organizationUserId?: Types.ObjectId;
  organizationAddress: string;
  organizationName: string;
  title: string;
  summary: string;
  targetAsset: string;
  categories: string[];
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
  scopeAssets: string[];
  outOfScope: string[];
  severityLevels: ISeverityTier[];
  minRewardEth: string;
  maxRewardEth: string;
  escrowBalanceEth: string;
  deadline: Date;
  submissionRequirements: string;
  rulesAndEligibility: string;
  submissionsCount: number;
  scopeHash: string;
  metadataHash: string;
  txHash?: string;
  status: ProgramStatus;
  createdAt: Date;
  updatedAt: Date;
}

const severityTierSchema = new Schema<ISeverityTier>(
  {
    severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], required: true },
    minEth: { type: String, required: true },
    maxEth: { type: String, required: true },
  },
  { _id: false },
);

const bountySchema = new Schema<IBounty>(
  {
    onChainBountyId: { type: Number, index: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', index: true },
    organizationUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    organizationAddress: { type: String, required: true, lowercase: true, trim: true, index: true },
    organizationName: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    summary: { type: String, required: true, trim: true, maxlength: 5000 },
    targetAsset: { type: String, required: true, trim: true },
    categories: { type: [String], default: [], index: true },
    difficulty: {
      type: String,
      enum: ['Beginner', 'Intermediate', 'Advanced', 'Expert'],
      default: 'Intermediate',
      index: true,
    },
    scopeAssets: { type: [String], default: [] },
    outOfScope: { type: [String], default: [] },
    severityLevels: { type: [severityTierSchema], default: [] },
    minRewardEth: { type: String, required: true, default: '0.1' },
    maxRewardEth: { type: String, required: true },
    escrowBalanceEth: { type: String, required: true, default: '0' },
    deadline: { type: Date, required: true },
    submissionRequirements: { type: String, default: '' },
    rulesAndEligibility: { type: String, default: '' },
    submissionsCount: { type: Number, default: 0 },
    scopeHash: { type: String, required: true },
    metadataHash: { type: String, required: true },
    txHash: { type: String, trim: true },
    status: {
      type: String,
      enum: ['active', 'paused', 'cancelled', 'completed'],
      default: 'active',
      index: true,
    },
  },
  { timestamps: true },
);

bountySchema.index({ title: 'text', summary: 'text', organizationName: 'text' });

export const Bounty = model<IBounty>('Bounty', bountySchema);
