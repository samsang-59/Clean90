// Phase engine — the heart of the app (Phase 2/3). Pure functions, no DB.
// Source of truth for the 9-phase model and the shrinking grace budget.
// (Values from 00-requirement-analysis.md; confirm before relying on them.)

export const PHASE_DAYS = 10;        // each phase = 10 days
export const TOTAL_PHASES = 9;       // 9 phases => 90 days
export const TOTAL_DAYS = PHASE_DAYS * TOTAL_PHASES;

// Grace budget = allowed "off" days WITHIN a phase before elimination.
// Phase 1 => 5, shrinking by 1, floored at 0 from phase 6 onward.
export const GRACE_BUDGET = { 1: 5, 2: 4, 3: 3, 4: 2, 5: 1, 6: 0, 7: 0, 8: 0, 9: 0 };

// phaseForDay(dayNumber 1..90) -> phase 1..9
export function phaseForDay(dayNumber) {
  return Math.min(TOTAL_PHASES, Math.ceil(dayNumber / PHASE_DAYS));
}

// graceFor(phase) -> allowed off-days for that phase
export function graceFor(phase) {
  return GRACE_BUDGET[phase] ?? 0;
}

// phaseDayRange(phase) -> [firstDay, lastDay] inclusive, for counting grace within a phase
export function phaseDayRange(phase) {
  return [(phase - 1) * PHASE_DAYS + 1, phase * PHASE_DAYS];
}

// TASK = an atomic daily task; TRACK 'all' expands to all three (02-models §1).
export const TASKS = ['no_sugar', 'no_junk', 'workout'];
// tasksForTrack(track) -> the tasks a run must mark each day
export function tasksForTrack(track) {
  return track === 'all' ? [...TASKS] : [track];
}
