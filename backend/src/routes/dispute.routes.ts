import { Router } from 'express';
import {
  createDisputeSchema,
  listDisputes,
  raiseDispute,
  resolveDispute,
  resolveDisputeSchema,
} from '../controllers/dispute.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

router.get('/', authenticate, listDisputes);
router.post('/', authenticate, validateRequest(createDisputeSchema), raiseDispute);
router.patch(
  '/:id/resolve',
  authenticate,
  requireRole('admin'),
  validateRequest(resolveDisputeSchema),
  resolveDispute,
);

export default router;
