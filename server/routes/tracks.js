// Tracks routes — Phase 2.  GET /  -> list the 4 enrollment options + phase/grace config.
// Public (no auth): the Enroll page needs this before a user commits to a run.
// Pure static config — no DB. Source of truth for the phase math is engine/phases.js.
import { Router } from 'express';
import {
  GRACE_BUDGET,
  PHASE_DAYS,
  TOTAL_PHASES,
  TOTAL_DAYS,
  tasksForTrack,
} from '../engine/phases.js';

const router = Router();

export const MAX_REST_DAYS = 2;
export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

// The four enrollment options (00-requirement-analysis §6). `needsRoutineMode` and
// `allowsRestDays` tell the frontend which extra pickers to show, and mirror exactly
// what enrollInput validates server-side.
const TRACKS = [
  {
    id: 'no_sugar',
    label: 'No Sugar',
    type: 'abstinence',
    dailyQuestion: 'Did you avoid sugar today?',
    graceLabel: 'cheat days',
    needsRoutineMode: false,
    allowsRestDays: false,
  },
  {
    id: 'no_junk',
    label: 'No Junk',
    type: 'abstinence',
    dailyQuestion: 'Did you avoid junk food today?',
    graceLabel: 'cheat days',
    needsRoutineMode: false,
    allowsRestDays: false,
  },
  {
    id: 'workout',
    label: 'Workout',
    type: 'routine',
    dailyQuestion: 'Did you complete today’s workout?',
    graceLabel: 'missed days',
    needsRoutineMode: true,
    allowsRestDays: true,
  },
  {
    id: 'all',
    label: 'ALL (hardcore)',
    type: 'bundle',
    dailyQuestion: 'Did you do sugar, junk and workout today?',
    graceLabel: 'per-task budget',
    needsRoutineMode: true,
    allowsRestDays: true,
  },
].map((t) => ({ ...t, tasks: tasksForTrack(t.id) }));

// GET /api/v1/tracks -> { tracks, phases, restDays }
router.get('/', (req, res) => {
  res.json({
    tracks: TRACKS,
    phases: {
      count: TOTAL_PHASES,
      days: PHASE_DAYS,
      totalDays: TOTAL_DAYS,
      grace: GRACE_BUDGET,
    },
    restDays: { max: MAX_REST_DAYS, weekdays: WEEKDAYS },
  });
});

export default router;
