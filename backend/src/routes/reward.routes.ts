import { Router } from 'express';
import {
  getEscrowInfo,
  getRewardHistory,
  getTransactions,
  verifyTransactionHash,
  verifyTxSchema,
} from '../controllers/reward.controller';
import { authenticate } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

router.get('/', authenticate, getRewardHistory);
router.get('/escrow/:bountyId', getEscrowInfo);
router.post('/verify-tx', authenticate, validateRequest(verifyTxSchema), verifyTransactionHash);
router.get('/transactions', authenticate, getTransactions);

export default router;
