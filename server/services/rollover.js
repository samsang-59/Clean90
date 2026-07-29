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
import db from '../db.js';
import { addDays, todayTZ, dayNumber, isRestDay, dayIsCompliant } from '../core/time.js';
import { tasksForTrack, phaseForDay, phaseDayRange, graceFor } from '../engine/phases.js';

const findAllActive = db.prepare(`SELECT * FROM enrollments WHERE status = 'active'`);
const getCheckin = db.prepare(
  `SELECT * FROM checkins WHERE enrollment_id = ? AND day_number = ? AND task = ?`
);
// Auto check-in. ON CONFLICT DO NOTHING: a user's own log for the day is never overwritten.
const insertAuto = db.prepare(`
  INSERT INTO checkins (enrollment_id, day_number, date, task, status, source)
  VALUES (?, ?, ?, ?, ?, 'auto')
  ON CONFLICT(enrollment_id, day_number, task) DO NOTHING
`);
const countOffInPhase = db.prepare(`
  SELECT COUNT(*) AS n FROM checkins
  WHERE enrollment_id = ? AND task = ? AND status = 'off'
    AND day_number BETWEEN ? AND ? AND day_number <= ?
`);
const allCheckins = db.prepare(`SELECT * FROM checkins WHERE enrollment_id = ?`);

const eliminate = db.prepare(`
  UPDATE enrollments
     SET status = 'eliminated', current_day = ?, eliminated_at = ?, cooldown_until = ?, last_rollover_date = ?
   WHERE id = ?
`);
const advance = db.prepare(`
  UPDATE enrollments
     SET current_day = ?, current_streak = ?, status = ?, completed_at = ?, last_rollover_date = ?
   WHERE id = ?
`);

// runRollover(forDate) — the cron entry point. Finalizes every active run up to forDate.
export async function runRollover(forDate = todayTZ()) {
  for (const e of findAllActive.all()) {
    processEnrollment(e, forDate);
  }
}

// processEnrollment(enrollment, forDate) — advance one run through each unprocessed day
// in order (catch-up safe), auto-finalizing missing check-ins and checking elimination.
export function processEnrollment(enrollment, forDate = todayTZ()) {
  // Idempotency: this run is already finalized through forDate.
  if (enrollment.last_rollover_date && enrollment.last_rollover_date >= forDate) return;

  const targetDay = Math.min(90, dayNumber(enrollment.start_date, forDate));
  if (targetDay < 1) return;
  // First unprocessed day: the day after last_rollover_date, or day 1 for a brand-new run.
  const fromDay = enrollment.last_rollover_date
    ? dayNumber(enrollment.start_date, enrollment.last_rollover_date) + 1
    : 1;

  const tasks = tasksForTrack(enrollment.track);

  for (let d = fromDay; d <= targetDay; d++) {
    const dateOfD = addDays(enrollment.start_date, d - 1);

    // 1. ensure a check-in exists for each task (auto 'off', or 'rest' for an excused workout)
    for (const task of tasks) {
      if (!getCheckin.get(enrollment.id, d, task)) {
        const status = task === 'workout' && isRestDay(enrollment, dateOfD) ? 'rest' : 'off';
        insertAuto.run(enrollment.id, d, dateOfD, task, status);
      }
    }

    // 2/3. per-task grace within day d's phase — any task over budget ends the whole run
    const phase = phaseForDay(d);
    const [firstDay, lastDay] = phaseDayRange(phase);
    const budget = graceFor(phase);
    let busted = false;
    for (const task of tasks) {
      const { n: used } = countOffInPhase.get(enrollment.id, task, firstDay, lastDay, d);
      if (used > budget) {
        busted = true;
        break;
      }
    }
    if (busted) {
      eliminate.run(d, dateOfD, addDays(dateOfD, 14), dateOfD, enrollment.id);
      return; // journey over; later days aren't processed
    }

    // 4/5/6. advance day, recompute streak, complete at day 90
    const checkins = allCheckins.all(enrollment.id);
    let streak = 0;
    for (let k = d; k >= 1; k--) {
      if (dayIsCompliant(enrollment, k, checkins)) streak++;
      else break;
    }
    const completed = d === 90;
    advance.run(
      d,
      streak,
      completed ? 'completed' : 'active',
      completed ? dateOfD : enrollment.completed_at,
      dateOfD,
      enrollment.id
    );
    if (completed) return;
  }
}
