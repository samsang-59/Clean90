// Leaderboard route — Phase 4.  GET /?track=no_sugar|no_junk|workout|all&page=&size=
// One board PER TRACK: ranks that track's runs by current-run standing;
// eliminated runs appear frozen.
import { Router } from 'express';
import { validateQuery } from '../validators/validate.js';
import { leaderboardQuery } from '../validators/leaderboardValidator.js';
import { listLeaderboard } from '../controllers/leaderboardController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, validateQuery(leaderboardQuery), listLeaderboard);

export default router;
