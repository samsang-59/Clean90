// Discipline score — Phase 4 (feeds the leaderboard). CURRENT-RUN STANDING, per run.
// Measures how well the current 90-day run is going (start-date independent), 00-req §9:
//   standing = compliance_rate% * 1.0 + current_phase * 8 + current_streak * 1.5
//   where compliance_rate% = compliant_days / days_elapsed * 100,
//         current_streak   = consecutive compliant days ending today (0 after an off day).
// Eliminated runs freeze at their final standing (their check-ins stop) and slide down.
// No seasonal reset in v1. Weights are tunable (keep them in one place).
//
// leaderboard = each user's current/most-recent run -> standingForRun -> sort desc.
// TODO(Phase 4): implement standingForRun(enrollment, checkins) using engine/phases.js.
export const WEIGHTS = { compliance: 1.0, phase: 8, streak: 1.5 };
export function standingForRun(/* enrollment, checkins */) { return 0; }
