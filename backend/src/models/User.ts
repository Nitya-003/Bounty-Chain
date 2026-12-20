import { Document, Schema, model } from 'mongoose';

export type UserRole = 'researcher' | 'organization' | 'admin';

export interface IUser extends Document {
  email?: string;
  passwordHash?: string;
  handle: string;
  role: UserRole;
  walletAddress?: string;
  walletNonce?: string;
  walletChallengeMessage?: string;
  encryptionPublicKeyPem?: string;
  encryptionKeyFingerprint?: string;
  encryptionKeyBindingSignature?: string;
  bio?: string;
  specialties: string[];
  refreshTokenHashes: string[];
  isActive: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    handle: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 64,
    },
    role: {
      type: String,
      enum: ['researcher', 'organization', 'admin'],
      required: true,
      default: 'researcher',
      index: true,
    },
    walletAddress: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },
    walletNonce: {
      type: String,
      select: false,
    },
    walletChallengeMessage: {
      type: String,
      select: false,
    },
    encryptionPublicKeyPem: {
      type: String,
      trim: true,
    },
    encryptionKeyFingerprint: {
      type: String,
      trim: true,
    },
    encryptionKeyBindingSignature: {
      type: String,
      trim: true,
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    specialties: {
      type: [String],
      default: [],
    },
    refreshTokenHashes: {
      type: [String],
      default: [],
      select: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
    },
  },
  { timestamps: true },
);

export const User = model<IUser>('User', userSchema);
