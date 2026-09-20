// Rollover service — Phase 3. The daily state machine, called by the scheduler
// (and testable directly). For each ACTIVE enrollment, and FOR EACH of its tasks
// (single tracks = 1 task; ALL = 3 tasks: no_sugar, no_junk, workout):
//   1. Ensure the day has a checkin for that task; if missing, auto-insert status='off'
//      (no-check-in counts against the budget — see 00-requirement-analysis §7),
//      EXCEPT the workout task on a rest weekday (isRestDay) -> auto 'rest' (neutral, no grace).
//   2. Recompute off-days used for that task in the current phase ('rest' never counts).
//   3. If a task's off-used > graceFor(currentPhase) -> eliminate the whole run
//      (set status, cooldown_until = today + 14d). In ALL mode, ANY task breaching ends it.
//   4. Else advance current_day (+1); crossing a phase boundary bumps the phase
//      (grace resets because it's counted within the new phase).
//   5. If current_day > 90 -> status='completed'.
//   6. Update current_streak (a day counts if every EXPECTED task was done; a rest day is
//      excused and does NOT break the streak).
//   Idempotency: track last_rollover_date per enrollment; skip days already processed so a
//   re-run (or overlapping run) never double-counts (see 01-architecture-decisions §2.7).
import { addDays, todayTZ, dayNumber, isRestDay, computeStreak } from '../core/time.js';
import { tasksForTrack, phaseForDay, phaseDayRange, graceFor, TOTAL_DAYS } from '../engine/phases.js';
import * as enrollmentRepository from '../repositories/enrollmentRepository.js';
import * as checkinRepository from '../repositories/checkinRepository.js';
import { withTransaction } from '../repositories/transaction.js';

// runRollover(forDate) — the cron entry point. Finalizes every active run up to forDate.
export async function runRollover(forDate = todayTZ()) {
  for (const e of enrollmentRepository.findAllActive()) {
    processEnrollment(e, forDate);
  }
}

// processEnrollment(enrollment, forDate) — advance one run through each unprocessed day
// in order (catch-up safe), auto-finalizing missing check-ins and checking elimination.
export function processEnrollment(enrollment, forDate = todayTZ()) {
  // Idempotency: this run is already finalized through forDate.
  if (enrollment.last_rollover_date && enrollment.last_rollover_date >= forDate) return;

  const targetDay = Math.min(TOTAL_DAYS, dayNumber(enrollment.start_date, forDate));
  if (targetDay < 1) return;
  // First unprocessed day: the day after last_rollover_date, or day 1 for a brand-new run.
  const fromDay = enrollment.last_rollover_date
    ? dayNumber(enrollment.start_date, enrollment.last_rollover_date) + 1
    : 1;

  const tasks = tasksForTrack(enrollment.track);

  // Each day is finalized in ONE transaction (findings §4): the auto check-ins
  // for that day and the enrollment row they decide (advance / eliminate,
  // including last_rollover_date) commit together. A crash mid-day therefore
  // leaves the run at the last fully finalized day, and the next run picks up
  // exactly where it stopped — the idempotency guard stays true.
  for (let d = fromDay; d <= targetDay; d++) {
    const outcome = withTransaction(() => processDay(enrollment, d, tasks));
    if (outcome === 'stop') return;
  }
}

// processDay(enrollment, d, tasks) — one day of the state machine. Runs inside a
// transaction; returns 'stop' when the run ended (eliminated or completed).
function processDay(enrollment, d, tasks) {
  const dateOfD = addDays(enrollment.start_date, d - 1);

  // 1. ensure a check-in exists for each task (auto 'off', or 'rest' for an excused workout)
  for (const task of tasks) {
    if (!checkinRepository.findOne(enrollment.id, d, task)) {
      const status = task === 'workout' && isRestDay(enrollment, dateOfD) ? 'rest' : 'off';
      checkinRepository.insertAuto(enrollment.id, d, dateOfD, task, status);
    }
  }

  // 2/3. per-task grace within day d's phase — any task over budget ends the whole run
  const phase = phaseForDay(d);
  const [firstDay, lastDay] = phaseDayRange(phase);
  const budget = graceFor(phase);
  let busted = false;
  for (const task of tasks) {
    const used = checkinRepository.countOffInPhase(enrollment.id, task, firstDay, lastDay, d);
    if (used > budget) {
      busted = true;
      break;
    }
  }
  if (busted) {
    enrollmentRepository.eliminateAfterRollover({
      id: enrollment.id,
      currentDay: d,
      eliminatedAt: dateOfD,
      cooldownUntil: addDays(dateOfD, 14),
      lastRolloverDate: dateOfD,
    });
    return 'stop'; // journey over; later days aren't processed
  }

  // 4/5/6. advance day, recompute streak, complete at day 90
  const checkins = checkinRepository.findAllByEnrollmentId(enrollment.id);
  const streak = computeStreak(enrollment, checkins, d);
  const completed = d === TOTAL_DAYS;
  enrollmentRepository.advanceAfterRollover({
    id: enrollment.id,
    currentDay: d,
    currentStreak: streak,
    status: completed ? 'completed' : 'active',
    completedAt: completed ? dateOfD : enrollment.completed_at,
    lastRolloverDate: dateOfD,
  });
  return completed ? 'stop' : 'continue';
}
