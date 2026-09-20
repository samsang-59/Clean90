// Validators — check-in input shape (05-schemas.md). [P3]
import { z } from 'zod';
import { TASKS, USER_CHECKIN_STATUSES } from '../engine/phases.js';

// Same vocabulary the DB's CHECK constraints enforce (models/checkinModel.js),
// read from engine/phases.js so the two can never drift.
// 'rest' is system-only (set by rollover on a rest weekday) — legal in the DB,
// never user-sendable, so it is NOT in USER_CHECKIN_STATUSES.
const TASK = z.enum(TASKS);
const STATUS = z.enum(USER_CHECKIN_STATUSES);

export const checkinInput = z.object({
  task: TASK,
  status: STATUS,
  note: z.string().max(500).optional(),
});
