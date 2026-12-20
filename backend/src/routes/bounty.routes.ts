import { Router } from 'express';
import {
  bountyIdParamSchema,
  createBounty,
  createBountySchema,
  getBountyById,
  listBounties,
  listBountiesQuerySchema,
  updateBounty,
  updateBountySchema,
} from '../controllers/bounty.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

router.get('/', validateRequest(listBountiesQuerySchema), listBounties);
router.get('/:id', validateRequest(bountyIdParamSchema), getBountyById);
router.post(
  '/',
  authenticate,
  requireRole('organization', 'admin'),
  validateRequest(createBountySchema),
  createBounty,
);
router.patch(
  '/:id',
  authenticate,
  requireRole('organization', 'admin'),
  validateRequest(updateBountySchema),
  updateBounty,
);

export default router;
