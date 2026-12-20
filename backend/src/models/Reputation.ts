import { Document, Schema, Types, model } from 'mongoose';

export interface IAchievement {
  id: string;
  name: string;
  description: string;
  unlockedAt: Date;
}

export interface IReputation extends Document {
  userId: Types.ObjectId;
  walletAddress?: string;
  handle: string;
  points: number;
  acceptedReports: number;
  rejectedReports: number;
  paidReports: number;
  completedMilestones: number;
  totalRewardsWei: string;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  achievements: IAchievement[];
  createdAt: Date;
  updatedAt: Date;
}

const achievementSchema = new Schema<IAchievement>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    description: { type: String, required: true },
    unlockedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const reputationSchema = new Schema<IReputation>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    walletAddress: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    handle: { type: String, required: true, trim: true },
    points: { type: Number, default: 0, index: true },
    acceptedReports: { type: Number, default: 0 },
    rejectedReports: { type: Number, default: 0 },
    paidReports: { type: Number, default: 0 },
    completedMilestones: { type: Number, default: 0 },
    totalRewardsWei: { type: String, default: '0' },
    criticalCount: { type: Number, default: 0 },
    highCount: { type: Number, default: 0 },
    mediumCount: { type: Number, default: 0 },
    lowCount: { type: Number, default: 0 },
    achievements: { type: [achievementSchema], default: [] },
  },
  { timestamps: true },
);

export const Reputation = model<IReputation>('Reputation', reputationSchema);
