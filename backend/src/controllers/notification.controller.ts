import { Request, Response } from 'express';
import { assertDatabaseConnected } from '../db/mongoose';
import { Notification } from '../models/Notification';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

export const listMyNotifications = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const notifications = await Notification.find({ userId: req.auth?.userId })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.status(200).json({ success: true, data: notifications });
});

export const markNotificationRead = asyncHandler(async (req: Request, res: Response) => {
  assertDatabaseConnected();
  const updated = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.auth?.userId },
    { read: true },
    { new: true },
  ).lean();

  if (!updated) {
    throw new ApiError(404, 'Notification not found');
  }

  res.status(200).json({ success: true, data: updated });
});
