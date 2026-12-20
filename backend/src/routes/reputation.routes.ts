import { Router } from 'express';
import {
  getRankings,
  getResearcherReputation,
  rankingsQuerySchema,
} from '../controllers/reputation.controller';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

router.get('/rankings', validateRequest(rankingsQuerySchema), getRankings);
router.get('/:identifier', getResearcherReputation);

export default router;
