// Check-in routes — Phase 3.
//   POST /            submit a check-in { task, status: 'done' | 'off', note? }
//   GET  /me          this enrollment's check-in history (for the calendar view)
// Enforces one check-in per day PER TASK (UNIQUE(enrollment_id, day_number, task)).
import { Router } from 'express';
import { validate } from '../validators/validate.js';
import { checkinInput } from '../validators/checkinValidator.js';
import * as checkinController from '../controllers/checkinController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/', requireAuth, validate(checkinInput), checkinController.submitCheckin);
router.get('/me', requireAuth, checkinController.getCheckins);

export default router;
