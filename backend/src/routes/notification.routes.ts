import { Router } from 'express';
import { listMyNotifications, markNotificationRead } from '../controllers/notification.controller';
import { authenticate } from '../middleware/auth';

const router = Router();

router.get('/', authenticate, listMyNotifications);
router.patch('/:id/read', authenticate, markNotificationRead);

export default router;
