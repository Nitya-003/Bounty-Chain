import mongoose from 'mongoose';
import { Notification } from '../models/Notification';
import { logger } from '../utils/logger';

export async function createNotification(params: {
  userId?: string | mongoose.Types.ObjectId;
  type: 'submission' | 'triage' | 'payout' | 'dispute' | 'system';
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  if (!params.userId || mongoose.connection.readyState !== 1) return;
  try {
    await Notification.create({
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      metadata: params.metadata,
    });
  } catch (error) {
    logger.warn('Failed to create notification', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
