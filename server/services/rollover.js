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
// TODO(Phase 3): implement runRollover(forDate) and processEnrollment(enrollment).
export async function runRollover(/* forDate */) {}
