import mongoose from 'mongoose';
import { AuditLog } from '../models/AuditLog';
import { logger } from '../utils/logger';

export interface RecordAuditParams {
  actorUserId?: string;
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  ipAddress?: string;
  metadata?: Record<string, unknown>;
}

export async function recordAuditLog(params: RecordAuditParams): Promise<void> {
  try {
    if (mongoose.connection.readyState === 1) {
      await AuditLog.create({
        actorUserId: params.actorUserId
          ? new mongoose.Types.ObjectId(params.actorUserId)
          : undefined,
        actorRole: params.actorRole,
        action: params.action,
        resourceType: params.resourceType,
        resourceId: params.resourceId,
        ipAddress: params.ipAddress,
        metadata: params.metadata,
      });
    }
    logger.info(`AUDIT:${params.action}`, {
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      actorUserId: params.actorUserId,
    });
  } catch (error) {
    logger.warn('Failed to persist audit log entry', {
      action: params.action,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
