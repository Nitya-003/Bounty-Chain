import { Document, Schema, model } from 'mongoose';

export interface ITransaction extends Document {
  txHash: string;
  chainId: number;
  contractName: string;
  eventName: string;
  onChainBountyId?: number;
  onChainSubmissionId?: number;
  fromAddress: string;
  toAddress?: string;
  valueWei: string;
  blockNumber: number;
  verified: boolean;
  status: 'confirmed' | 'reverted';
  eventArgs?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const transactionSchema = new Schema<ITransaction>(
  {
    txHash: { type: String, required: true, unique: true, lowercase: true, trim: true },
    chainId: { type: Number, required: true, index: true },
    contractName: { type: String, required: true },
    eventName: { type: String, required: true, index: true },
    onChainBountyId: { type: Number, index: true },
    onChainSubmissionId: { type: Number, index: true },
    fromAddress: { type: String, required: true, lowercase: true, trim: true, index: true },
    toAddress: { type: String, lowercase: true, trim: true },
    valueWei: { type: String, default: '0' },
    blockNumber: { type: Number, required: true },
    verified: { type: Boolean, default: true },
    status: { type: String, enum: ['confirmed', 'reverted'], required: true },
    eventArgs: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

export const Transaction = model<ITransaction>('Transaction', transactionSchema);
