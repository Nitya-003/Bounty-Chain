import { Router } from 'express';
import {
  getRecipientPublicKeyForBounty,
  registerPublicKey,
  registerPublicKeySchema,
} from '../controllers/key.controller';
import { authenticate } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

router.post('/register', authenticate, validateRequest(registerPublicKeySchema), registerPublicKey);
router.get('/bounty/:bountyId', getRecipientPublicKeyForBounty);

export default router;
