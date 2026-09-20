// Shared UI config — Phase 5. Track metadata mirrors the design handoff
// (docs/design/README.md) and the backend's GET /tracks options.

export const TRACKS = [
  {
    id: 'no_sugar',
    label: 'No Sugar',
    type: 'abstinence',
    icon: '🚫',
    desc: 'Abstinence · cheat days = grace',
    tag: 'SOLO',
    tagColor: 'rgba(198,255,61,.9)',
    question: 'Did you avoid sugar today?',
    needsRoutineMode: false,
    allowsRestDays: false,
    tasks: ['no_sugar'],
  },
  {
    id: 'no_junk',
    label: 'No Junk',
    type: 'abstinence',
    icon: '🍔',
    desc: 'Abstinence · cheat days = grace',
    tag: 'SOLO',
    tagColor: 'rgba(198,255,61,.9)',
    question: 'Did you avoid junk food today?',
    needsRoutineMode: false,
    allowsRestDays: false,
    tasks: ['no_junk'],
  },
  {
    id: 'workout',
    label: 'Workout',
    type: 'routine',
    icon: '💪',
    desc: 'Guided or own routine + rest days',
    tag: 'ROUTINE',
    tagColor: 'rgba(122,200,255,.9)',
    question: 'Did you complete today’s workout?',
    needsRoutineMode: true,
    allowsRestDays: true,
    tasks: ['workout'],
  },
  {
    id: 'all',
    label: 'ALL',
    type: 'bundle',
    icon: '🔥',
    desc: 'All 3 tasks · per-task grace',
    tag: 'HARDCORE',
    tagColor: 'rgba(255,90,110,.95)',
    question: 'Did you do sugar, junk and workout today?',
    needsRoutineMode: true,
    allowsRestDays: true,
    tasks: ['no_sugar', 'no_junk', 'workout'],
  },
];

export const TRACK_BY_ID = Object.fromEntries(TRACKS.map((t) => [t.id, t]));

// Per-task labels + daily prompt (used on the check-in card, esp. for ALL).
export const TASK_META = {
  no_sugar: { label: 'No Sugar', question: 'Did you avoid sugar today?' },
  no_junk: { label: 'No Junk', question: 'Did you avoid junk food today?' },
  workout: { label: 'Workout', question: 'Did you complete today’s workout?' },
};

// Rest-day picker (workout/all only) — up to MAX_REST_DAYS weekdays.
export const WEEKDAYS = [
  { id: 'sun', label: 'S' },
  { id: 'mon', label: 'M' },
  { id: 'tue', label: 'T' },
  { id: 'wed', label: 'W' },
  { id: 'thu', label: 'T' },
  { id: 'fri', label: 'F' },
  { id: 'sat', label: 'S' },
];
export const MAX_REST_DAYS = 2;

// Leaderboard track tabs.
export const BOARD_TABS = [
  { id: 'no_sugar', label: 'No Sugar' },
  { id: 'no_junk', label: 'No Junk' },
  { id: 'workout', label: 'Workout' },
  { id: 'all', label: 'ALL' },
];

// Avatar palette by leaderboard rank (1→6+, cycles). From the handoff.
export const AVATAR_PALETTE = ['#ffd24a', '#d7d7e6', '#e39a5c', '#c6ff3d', '#8a5bc4', '#5b4bc4'];
export const avatarColor = (rank) => AVATAR_PALETTE[(rank - 1) % AVATAR_PALETTE.length];

export const MEDALS = ['🥇', '🥈', '🥉'];
