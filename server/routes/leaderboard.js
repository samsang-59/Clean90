// Leaderboard route — Phase 4.  GET /?track=no_sugar|no_junk|workout|all
// One board PER TRACK (00-req §9): ranks that track's runs by current-run standing
// (services/scoring.js standingForRun); eliminated runs appear frozen. Never hand-set.
import { Router } from 'express';
const router = Router();
// TODO(Phase 4): for the given track, compute each run's standing, sort desc, paginate.
export default router;
