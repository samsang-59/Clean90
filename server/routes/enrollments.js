// Enrollment routes — Phase 2.  (all require auth)
//   POST /     enroll { track, routineMode?, restDays? }
//   GET  /me   current enrollment state, cooldown notice, or null
import { Router } from 'express';
import { validate } from '../validators/validate.js';
import { enrollInput } from '../validators/enrollmentValidator.js';
import * as enrollmentController from '../controllers/enrollmentController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/', requireAuth, validate(enrollInput), enrollmentController.enroll);
router.get('/me', requireAuth, enrollmentController.getMyEnrollment);

export default router;
