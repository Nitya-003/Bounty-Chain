import { Router } from 'express';
import {
  getCurrentProfile,
  linkVerifiedWallet,
  linkWalletSchema,
  login,
  loginSchema,
  logout,
  logoutSchema,
  refreshSchema,
  refreshSession,
  register,
  registerSchema,
  requestWalletChallenge,
  updateCurrentProfile,
  updateProfileSchema,
  verifyWalletSignature,
  walletChallengeSchema,
  walletVerifySchema,
} from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth';
import { authRateLimiter } from '../middleware/rateLimiter';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

router.use(authRateLimiter);

router.post('/register', validateRequest(registerSchema), register);
router.post('/login', validateRequest(loginSchema), login);
router.post('/wallet/challenge', validateRequest(walletChallengeSchema), requestWalletChallenge);
router.post('/wallet/verify', validateRequest(walletVerifySchema), verifyWalletSignature);
router.post('/wallet/link', authenticate, validateRequest(linkWalletSchema), linkVerifiedWallet);
router.post('/wallet/link', authenticate, validateRequest(linkWalletSchema), linkVerifiedWallet);
router.post('/refresh', validateRequest(refreshSchema), refreshSession);
router.post('/logout', authenticate, validateRequest(logoutSchema), logout);
router.get('/me', authenticate, getCurrentProfile);
router.patch('/me', authenticate, validateRequest(updateProfileSchema), updateCurrentProfile);

export default router;
