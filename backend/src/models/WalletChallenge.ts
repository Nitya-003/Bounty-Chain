import { Document, Schema, model } from 'mongoose';
import { UserRole } from './User';

export interface IWalletChallenge extends Document {
  walletAddress: string;
  nonce: string;
  message: string;
  domain: string;
  chainId: number;
  role: Extract<UserRole, 'researcher' | 'organization'>;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const walletChallengeSchema = new Schema<IWalletChallenge>(
  {
    walletAddress: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    nonce: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    domain: {
      type: String,
      required: true,
    },
    chainId: {
      type: Number,
      required: true,
    },
    role: {
      type: String,
      enum: ['researcher', 'organization'],
      default: 'researcher',
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    },
  },
  { timestamps: true },
);

export const WalletChallenge = model<IWalletChallenge>('WalletChallenge', walletChallengeSchema);
