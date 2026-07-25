// Shared UI config — Phase 5.
// Four enrollment options; ALL is the hardcore bundle (3 parallel tasks, per-task grace).
// GRACE_BUDGET mirror (display only), phase labels, status colors.
export const TRACKS = [
  { id: 'no_sugar', label: 'No Sugar', type: 'abstinence' },
  { id: 'no_junk', label: 'No Junk', type: 'abstinence' },
  { id: 'workout', label: 'Workout', type: 'routine' },
  { id: 'all', label: 'ALL (hardcore)', type: 'bundle', tasks: ['no_sugar', 'no_junk', 'workout'] },
];

// Rest-day picker (workout/all only) — user chooses up to MAX_REST_DAYS weekdays.
export const WEEKDAYS = [
  { id: 'sun', label: 'Sun' }, { id: 'mon', label: 'Mon' }, { id: 'tue', label: 'Tue' },
  { id: 'wed', label: 'Wed' }, { id: 'thu', label: 'Thu' }, { id: 'fri', label: 'Fri' },
  { id: 'sat', label: 'Sat' },
];
export const MAX_REST_DAYS = 2;
