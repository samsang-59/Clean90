// Check-in routes — Phase 3.
//   POST /            submit a check-in { task, status: 'done' | 'off', note? }
//                     single tracks: task = the track id (one per day);
//                     ALL: one per task (no_sugar|no_junk|workout), up to three per day.
//   GET  /me          this enrollment's check-in history (for the calendar view)
// Enforces one check-in per day PER TASK (UNIQUE(enrollment_id, day_number, task)).
import { Router } from 'express';
const router = Router();
// TODO(Phase 3): create-checkin (recompute per-task grace, maybe eliminate), list history.
export default router;
