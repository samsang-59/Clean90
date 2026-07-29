// Discipline score — Phase 4 (feeds the leaderboard). CURRENT-RUN STANDING, per run.
// Measures how well the current 90-day run is going (start-date independent), 00-req §9:
//   standing = compliance_rate% * 1.0 + current_phase * 8 + current_streak * 1.5
//   where compliance_rate% = compliant_days / days_elapsed * 100,
//         current_streak   = consecutive compliant days ending today (0 after an off day).
// Eliminated runs freeze at their final standing (their check-ins stop) and slide down.
// No seasonal reset in v1. Weights are tunable (keep them in one place).
//
// leaderboard = each run for a track -> standingForRun -> sort desc.
import { phaseForDay } from '../engine/phases.js';
import { dayIsCompliant } from '../core/time.js';

export const WEIGHTS = { compliance: 1.0, phase: 8, streak: 1.5 };

const round1 = (x) => Math.round(x * 10) / 10; // 1 decimal — kills float noise

// compliantDays(enrollment, checkins) -> how many of days 1..current_day were fully held.
// Uses the SAME dayIsCompliant the rollover/streak logic uses, so scoring can never
// disagree with elimination about what "a clean day" means.
export function compliantDays(enrollment, checkins) {
  let n = 0;
  for (let d = 1; d <= enrollment.current_day; d++) {
    if (dayIsCompliant(enrollment, d, checkins)) n++;
  }
  return n;
}

// complianceRate(enrollment, checkins) -> 0..100. days_elapsed = current_day (>= 1).
export function complianceRate(enrollment, checkins) {
  const elapsed = Math.max(1, enrollment.current_day);
  return round1((compliantDays(enrollment, checkins) / elapsed) * 100);
}

// standingForRun(enrollment, checkins) -> the leaderboard number for one run.
export function standingForRun(enrollment, checkins) {
  const rate = complianceRate(enrollment, checkins);
  return round1(
    rate * WEIGHTS.compliance +
      phaseForDay(enrollment.current_day) * WEIGHTS.phase +
      enrollment.current_streak * WEIGHTS.streak
  );
}
