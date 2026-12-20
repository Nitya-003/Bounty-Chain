import { NextFunction, Request, Response } from 'express';
import { assertDatabaseConnected } from '../db/mongoose';
import { User, UserRole } from '../models/User';
import { verifyAccessToken } from '../services/token.service';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

export interface AuthenticatedContext {
  userId: string;
  role: UserRole;
  handle: string;
  walletAddress?: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthenticatedContext;
  }
}

export const authenticate = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Authentication token required');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const payload = verifyAccessToken(token);

    assertDatabaseConnected();
    const user = await User.findById(payload.sub).lean();
    if (!user || !user.isActive) {
      throw new ApiError(401, 'User account is inactive or no longer exists');
    }

    req.auth = {
      userId: String(user._id),
      role: user.role,
      handle: user.handle,
      walletAddress: user.walletAddress,
    };

    next();
  },
);

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new ApiError(401, 'Authentication required'));
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      next(new ApiError(403, 'Insufficient permissions for this resource'));
      return;
    }
    next();
  };
}
