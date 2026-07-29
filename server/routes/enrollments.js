// Enrollment routes — Phase 2.  (all require auth)
//   POST /     enroll { track, routineMode?, restDays? } (routineMode + restDays for
//              workout/all; restDays = 0-2 weekdays the workout is excused). Blocked if an
//              active enrollment exists or in cooldown; also serves "restart" after cooldown.
//   GET  /me   current enrollment state (phase, day, grace left, streak, standing, status)
//              or { cooldownUntil } / null when there's no active run  (camelCase API field)
// See 03-controllers.md (EnrollmentController), 05-schemas.md (enrollInput/EnrollmentState).
import { Router } from 'express';
import { z } from 'zod';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { todayTZ } from '../core/time.js';
import {
  phaseForDay,
  phaseDayRange,
  graceFor,
  tasksForTrack,
  TOTAL_DAYS,
} from '../engine/phases.js';
import { complianceRate, standingForRun } from '../services/scoring.js';
import { MAX_REST_DAYS } from './tracks.js';

const router = Router();

// ── schema (05-schemas.md) ────────────────────────────────────────────────────
const TRACK = z.enum(['no_sugar', 'no_junk', 'workout', 'all']);
const ROUTINE = z.enum(['guided', 'own']);
const WEEKDAY = z.enum(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']);

// Tracks whose runs include the workout task, so they carry routineMode + restDays.
const hasWorkout = (track) => track === 'workout' || track === 'all';

const enrollInput = z
  .object({
    track: TRACK,
    routineMode: ROUTINE.optional(),
    restDays: z.array(WEEKDAY).max(MAX_REST_DAYS).optional(),
  })
  // workout/all MUST choose guided vs own (00 §5b)
  .refine((v) => !hasWorkout(v.track) || !!v.routineMode, {
    message: 'routineMode is required for the workout and all tracks',
    path: ['routineMode'],
  })
  // food tracks have no routine and no rest days — reject the extras rather than ignore them
  .refine((v) => hasWorkout(v.track) || (v.routineMode === undefined && v.restDays === undefined), {
    message: 'routineMode and restDays are not allowed on no_sugar / no_junk',
    path: ['routineMode'],
  })
  .refine((v) => !v.restDays || new Set(v.restDays).size === v.restDays.length, {
    message: 'restDays must not contain duplicates',
    path: ['restDays'],
  });

// ── derived state (02-models §5 — computed, never stored) ─────────────────────
const restDaysArray = (s) => (s ? s.split(',').filter(Boolean) : []);

const countOffInPhase = db.prepare(`
  SELECT COUNT(*) AS n FROM checkins
  WHERE enrollment_id = ? AND task = ? AND status = 'off'
    AND day_number BETWEEN ? AND ? AND day_number <= ?
`);

// Per-task grace for the CURRENT phase. 'rest' is not 'off', so rest days never
// eat grace. Grace resets each phase automatically because we only count days
// inside the current phase's range.
function graceForRun(e) {
  const phase = phaseForDay(e.current_day);
  const [firstDay, lastDay] = phaseDayRange(phase);
  const budget = graceFor(phase);
  const grace = {};
  for (const task of tasksForTrack(e.track)) {
    const { n: used } = countOffInPhase.get(e.id, task, firstDay, lastDay, e.current_day);
    grace[task] = { used, budget, left: Math.max(0, budget - used) };
  }
  return grace;
}

// This run's check-ins — needed by scoring to derive complianceRate/standing.
const checkinsForRun = db.prepare(`SELECT * FROM checkins WHERE enrollment_id = ?`);

// EnrollmentState (05-schemas.md). complianceRate + standing are derived on read
// (Phase 4, services/scoring.js) from this run's check-ins — same numbers the
// leaderboard shows for this run.
export function enrollmentState(e) {
  const checkins = checkinsForRun.all(e.id);
  return {
    id: e.id,
    track: e.track,
    status: e.status,
    routineMode: e.routine_mode,
    restDays: restDaysArray(e.rest_days),
    startDate: e.start_date,
    currentDay: e.current_day,
    currentPhase: phaseForDay(e.current_day),
    currentStreak: e.current_streak,
    grace: graceForRun(e),
    daysLeft: Math.max(0, TOTAL_DAYS - e.current_day),
    complianceRate: complianceRate(e, checkins),
    standing: standingForRun(e, checkins),
    cooldownUntil: e.cooldown_until ?? null,
    eliminated: e.status === 'eliminated',
  };
}

const findActive = db.prepare(`SELECT * FROM enrollments WHERE user_id = ? AND status = 'active'`);
// The most recent eliminated run — its cooldown_until is what locks a user out.
const findLatestEliminated = db.prepare(`
  SELECT * FROM enrollments WHERE user_id = ? AND status = 'eliminated'
  ORDER BY eliminated_at DESC, id DESC LIMIT 1
`);

// ── POST /api/v1/enrollments — start (or restart) a run ───────────────────────
router.post('/', requireAuth, (req, res, next) => {
  const parsed = enrollInput.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: 'Invalid input', details: parsed.error.flatten().fieldErrors });
  }
  try {
    const userId = req.user.id;
    const { track, routineMode, restDays } = parsed.data;

    // one active run at a time (the partial unique index also guards this)
    if (findActive.get(userId)) {
      return res.status(409).json({ error: 'You already have an active run', code: 'ACTIVE_EXISTS' });
    }

    // 14-day lockout after elimination
    const today = todayTZ();
    const lastElim = findLatestEliminated.get(userId);
    if (lastElim?.cooldown_until && lastElim.cooldown_until > today) {
      return res.status(403).json({
        error: 'You are in cooldown after an elimination',
        code: 'IN_COOLDOWN',
        cooldownUntil: lastElim.cooldown_until,
      });
    }

    // food tracks store NULL for both extras
    const info = db
      .prepare(
        `INSERT INTO enrollments (user_id, track, status, routine_mode, rest_days, start_date, current_day, current_streak)
         VALUES (?, ?, 'active', ?, ?, ?, 1, 0)`
      )
      .run(
        userId,
        track,
        hasWorkout(track) ? routineMode : null,
        hasWorkout(track) && restDays?.length ? restDays.join(',') : null,
        today
      );

    const created = db.prepare('SELECT * FROM enrollments WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(enrollmentState(created));
  } catch (err) {
    // partial unique index tripped — same friendly error as the explicit check
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'You already have an active run', code: 'ACTIVE_EXISTS' });
    }
    next(err);
  }
});

// ── GET /api/v1/enrollments/me — the dashboard's source of truth ──────────────
router.get('/me', requireAuth, (req, res, next) => {
  try {
    const active = findActive.get(req.user.id);
    if (active) return res.json(enrollmentState(active));

    // no active run: surface the lockout so the UI can show a cooldown screen
    const lastElim = findLatestEliminated.get(req.user.id);
    const today = todayTZ();
    if (lastElim?.cooldown_until && lastElim.cooldown_until > today) {
      return res.json({ cooldownUntil: lastElim.cooldown_until });
    }
    res.json(null);
  } catch (err) {
    next(err);
  }
});

export default router;
