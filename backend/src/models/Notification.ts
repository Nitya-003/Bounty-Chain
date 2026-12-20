import { Document, Schema, Types, model } from 'mongoose';

export interface INotification extends Document {
  userId: Types.ObjectId;
  type: 'submission' | 'triage' | 'payout' | 'dispute' | 'system';
  title: string;
  message: string;
  read: boolean;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: ['submission', 'triage', 'payout', 'dispute', 'system'],
      required: true,
    },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 1000 },
    read: { type: Boolean, default: false, index: true },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

export const Notification = model<INotification>('Notification', notificationSchema);
