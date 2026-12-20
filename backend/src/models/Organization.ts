import { Document, Schema, Types, model } from 'mongoose';

export interface IOrganization extends Document {
  ownerUserId: Types.ObjectId;
  name: string;
  slug: string;
  walletAddress: string;
  website?: string;
  securityEmail: string;
  description: string;
  encryptionPublicKeyPem?: string;
  encryptionKeyFingerprint?: string;
  encryptionKeyBindingSignature?: string;
  verified: boolean;
  totalEscrowedWei: string;
  totalDistributedWei: string;
  createdAt: Date;
  updatedAt: Date;
}

const organizationSchema = new Schema<IOrganization>(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    walletAddress: { type: String, required: true, lowercase: true, trim: true, index: true },
    website: { type: String, trim: true },
    securityEmail: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    encryptionPublicKeyPem: { type: String, trim: true },
    encryptionKeyFingerprint: { type: String, trim: true },
    encryptionKeyBindingSignature: { type: String, trim: true },
    verified: { type: Boolean, default: false },
    totalEscrowedWei: { type: String, default: '0' },
    totalDistributedWei: { type: String, default: '0' },
  },
  { timestamps: true },
);

export const Organization = model<IOrganization>('Organization', organizationSchema);
