import { Router } from 'express';
import {
  createSubmission,
  createSubmissionSchema,
  getEncryptedSubmissionAuthorized,
  getMySubmissions,
  getOrganizationSubmissions,
  getSubmissionAccessLogs,
  purgeExpiredSubmissions,
  reviewSubmission,
  reviewSubmissionSchema,
  updateMilestoneSchema,
  updateRetentionSchema,
  updateSubmissionMilestone,
  updateSubmissionRetention,
} from '../controllers/submission.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

router.post(
  '/',
  authenticate,
  requireRole('researcher', 'admin'),
  validateRequest(createSubmissionSchema),
  createSubmission,
);

router.get('/my', authenticate, getMySubmissions);
router.get(
  '/organization',
  authenticate,
  requireRole('organization', 'admin'),
  getOrganizationSubmissions,
);
router.get('/:id/encrypted', authenticate, getEncryptedSubmissionAuthorized);
router.get('/:id/access-logs', authenticate, getSubmissionAccessLogs);
router.patch(
  '/:id/retention',
  authenticate,
  requireRole('organization', 'admin'),
  validateRequest(updateRetentionSchema),
  updateSubmissionRetention,
);
router.post(
  '/retention/purge-expired',
  authenticate,
  requireRole('admin'),
  purgeExpiredSubmissions,
);
router.patch(
  '/:id/review',
  authenticate,
  requireRole('organization', 'admin'),
  validateRequest(reviewSubmissionSchema),
  reviewSubmission,
);
router.patch(
  '/:id/milestones/:index',
  authenticate,
  requireRole('organization', 'admin'),
  validateRequest(updateMilestoneSchema),
  updateSubmissionMilestone,
);

export default router;
