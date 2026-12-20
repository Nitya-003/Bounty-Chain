import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { openApiSpec } from '../docs/openapi';
import authRoutes from './auth.routes';
import bountyRoutes from './bounty.routes';
import disputeRoutes from './dispute.routes';
import healthRoutes from './health.routes';
import keyRoutes from './key.routes';
import notificationRoutes from './notification.routes';
import organizationRoutes from './organization.routes';
import reputationRoutes from './reputation.routes';
import rewardRoutes from './reward.routes';
import submissionRoutes from './submission.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/keys', keyRoutes);
router.use('/organizations', organizationRoutes);
router.use('/bounties', bountyRoutes);
router.use('/submissions', submissionRoutes);
router.use('/rewards', rewardRoutes);
router.use('/reputation', reputationRoutes);
router.use('/disputes', disputeRoutes);
router.use('/notifications', notificationRoutes);

router.get('/openapi.json', (_req, res) => {
  res.status(200).json(openApiSpec);
});
router.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

export default router;
