// Service — track config. Pure static domain data, no DB. [P2]
import {
  GRACE_BUDGET,
  PHASE_DAYS,
  TOTAL_PHASES,
  TOTAL_DAYS,
  tasksForTrack,
  WEEKDAYS,
} from '../engine/phases.js';

export const MAX_REST_DAYS = 2;
// Re-exported for the validators/frontend; the list itself lives in the domain
// engine so time.js, the validators and this payload all agree.
export { WEEKDAYS };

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

// getTracksOverview() -> the full GET /tracks payload.
export function getTracksOverview() {
  return {
    tracks: TRACKS,
    phases: {
      count: TOTAL_PHASES,
      days: PHASE_DAYS,
      totalDays: TOTAL_DAYS,
      grace: GRACE_BUDGET,
    },
    restDays: { max: MAX_REST_DAYS, weekdays: WEEKDAYS },
  };
}
