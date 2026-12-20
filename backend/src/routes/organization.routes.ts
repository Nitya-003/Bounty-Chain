import { Router } from 'express';
import {
  createOrganizationProfile,
  createOrganizationSchema,
  getMyOrganization,
  getOrganizationBounties,
  getOrganizationById,
  getOrganizationDashboard,
  updateMyOrganization,
  updateOrganizationSchema,
} from '../controllers/organization.controller';
import { getOrganizationSubmissions } from '../controllers/submission.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

router.post(
  '/',
  authenticate,
  requireRole('organization', 'admin'),
  validateRequest(createOrganizationSchema),
  createOrganizationProfile,
);
router.get('/me', authenticate, requireRole('organization', 'admin'), getMyOrganization);
router.patch(
  '/me',
  authenticate,
  requireRole('organization', 'admin'),
  validateRequest(updateOrganizationSchema),
  updateMyOrganization,
);
router.get(
  '/dashboard',
  authenticate,
  requireRole('organization', 'admin'),
  getOrganizationDashboard,
);
router.get(
  '/bounties',
  authenticate,
  requireRole('organization', 'admin'),
  getOrganizationBounties,
);
router.get(
  '/submissions',
  authenticate,
  requireRole('organization', 'admin'),
  getOrganizationSubmissions,
);
router.get('/:id', getOrganizationById);

export default router;
