// Tracks routes — Phase 2.  GET /  -> list the 4 enrollment options + phase/grace config.
// Public (no auth): the Enroll page needs this before a user commits to a run.
import { Router } from 'express';
import { listTracks } from '../controllers/trackController.js';

const router = Router();

router.get('/', listTracks);

export default router;
