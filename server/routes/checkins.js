// Check-in routes — Phase 3.
//   POST /            submit a check-in { task, status: 'done' | 'off', note? }
//                     single tracks: task = the track id (one per day);
//                     ALL: one per task (no_sugar|no_junk|workout), up to three per day.
//   GET  /me          this enrollment's check-in history (for the calendar view)
// Enforces one check-in per day PER TASK (UNIQUE(enrollment_id, day_number, task)).
// See 03-controllers.md (CheckinController) + 05-schemas.md (checkinInput).
import { Router } from 'express';
import { z } from 'zod';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { todayTZ, addDays, dayNumber, dayIsCompliant } from '../core/time.js';
import { tasksForTrack, phaseForDay, phaseDayRange, graceFor } from '../engine/phases.js';
import { enrollmentState } from './enrollments.js';

const router = Router();

// ── schema (05-schemas.md) ────────────────────────────────────────────────────
// 'rest' is system-only (set by rollover on a rest weekday) — never user-sendable.
const TASK = z.enum(['no_sugar', 'no_junk', 'workout']);
const STATUS = z.enum(['done', 'off']);
const checkinInput = z.object({
  task: TASK,
  status: STATUS,
  note: z.string().max(500).optional(),
});

// ── prepared statements ───────────────────────────────────────────────────────
const findActive = db.prepare(`SELECT * FROM enrollments WHERE user_id = ? AND status = 'active'`);
const getCheckin = db.prepare(
  `SELECT * FROM checkins WHERE enrollment_id = ? AND day_number = ? AND task = ?`
);
// Upsert: the UNIQUE(enrollment_id, day_number, task) index makes re-logging today's
// task an overwrite (source flips back to 'user' if it was an auto-off).
const upsertCheckin = db.prepare(`
  INSERT INTO checkins (enrollment_id, day_number, date, task, status, source, note)
  VALUES (?, ?, ?, ?, ?, 'user', ?)
  ON CONFLICT(enrollment_id, day_number, task)
  DO UPDATE SET status = excluded.status, source = 'user', note = excluded.note
`);
// Off-days used for a task WITHIN the current phase, up to today. 'rest' never counts.
const countOffInPhase = db.prepare(`
  SELECT COUNT(*) AS n FROM checkins
  WHERE enrollment_id = ? AND task = ? AND status = 'off'
    AND day_number BETWEEN ? AND ? AND day_number <= ?
`);
const allCheckins = db.prepare(
  `SELECT * FROM checkins WHERE enrollment_id = ? ORDER BY day_number, task`
);

// Consecutive fully-compliant days ending at `upToDay` (0 once a non-compliant day is hit).
function computeStreak(enrollment, checkins, upToDay) {
  let streak = 0;
  for (let d = upToDay; d >= 1; d--) {
    if (dayIsCompliant(enrollment, d, checkins)) streak++;
    else break;
  }
  return streak;
}

// Row -> API Checkin shape (camelCase; 05-schemas.md).
function shapeCheckin(c) {
  return {
    id: c.id,
    dayNumber: c.day_number,
    date: c.date,
    task: c.task,
    status: c.status,
    source: c.source,
    note: c.note ?? null,
  };
}

// ── POST /api/v1/checkins — log today's status for one task ────────────────────
router.post('/', requireAuth, (req, res, next) => {
  const parsed = checkinInput.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: 'Invalid input', details: parsed.error.flatten().fieldErrors });
  }
  try {
    const e = findActive.get(req.user.id);
    if (!e) {
      return res
        .status(404)
        .json({ error: 'No active enrollment', code: 'NO_ACTIVE_ENROLLMENT' });
    }

    const { task, status, note } = parsed.data;
    // business rule the schema can't express: the task must belong to this run's track
    if (!tasksForTrack(e.track).includes(task)) {
      return res.status(400).json({
        error: `Task '${task}' is not part of your ${e.track} run`,
        code: 'TASK_NOT_IN_TRACK',
      });
    }

    const today = todayTZ();
    const day = dayNumber(e.start_date, today);
    if (day < 1 || day > 90) {
      return res
        .status(400)
        .json({ error: 'This run is outside its 90-day window', code: 'OUT_OF_RANGE' });
    }

    // upsert the check-in for (run, today's day, task)
    upsertCheckin.run(e.id, day, today, task, status, note ?? null);

    // recount this task's off-days in today's phase; over budget -> eliminate the whole run
    const phase = phaseForDay(day);
    const [firstDay, lastDay] = phaseDayRange(phase);
    const { n: used } = countOffInPhase.get(e.id, task, firstDay, lastDay, day);

    if (used > graceFor(phase)) {
      db.prepare(
        `UPDATE enrollments
           SET status = 'eliminated', current_day = ?, eliminated_at = ?, cooldown_until = ?
         WHERE id = ?`
      ).run(day, today, addDays(today, 14), e.id);
    } else {
      const checkins = allCheckins.all(e.id);
      const streak = computeStreak(e, checkins, day);
      const completed = day === 90;
      db.prepare(
        `UPDATE enrollments
           SET current_day = ?, current_streak = ?, status = ?, completed_at = ?
         WHERE id = ?`
      ).run(day, streak, completed ? 'completed' : 'active', completed ? today : e.completed_at, e.id);
    }

    const fresh = db.prepare('SELECT * FROM enrollments WHERE id = ?').get(e.id);
    const checkin = getCheckin.get(e.id, day, task);
    res.json({ checkin: shapeCheckin(checkin), enrollment: enrollmentState(fresh) });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/v1/checkins/me — this run's history (calendar view) ───────────────
router.get('/me', requireAuth, (req, res, next) => {
  try {
    const e = findActive.get(req.user.id);
    if (!e) {
      return res
        .status(404)
        .json({ error: 'No active enrollment', code: 'NO_ACTIVE_ENROLLMENT' });
    }
    res.json(allCheckins.all(e.id).map(shapeCheckin));
  } catch (err) {
    next(err);
  }
});

export default router;
