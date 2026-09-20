// Repository — the only place `enrollments` SQL is written. [P2, extended P3]
import db from '../db.js';

const findActiveByUserIdStmt = db.prepare(
  `SELECT * FROM enrollments WHERE user_id = ? AND status = 'active'`
);
// The most recent eliminated run — its cooldown_until is what locks a user out.
const findLatestEliminatedByUserIdStmt = db.prepare(`
  SELECT * FROM enrollments WHERE user_id = ? AND status = 'eliminated'
  ORDER BY eliminated_at DESC, id DESC LIMIT 1
`);
const findByIdStmt = db.prepare('SELECT * FROM enrollments WHERE id = ?');
const findAllActiveStmt = db.prepare(`SELECT * FROM enrollments WHERE status = 'active'`);
// Every run on a track (active + eliminated + completed), with its owner's name.
// INDEX(track, status) covers this filter. [P4 — leaderboard]
const findAllByTrackWithOwnerNameStmt = db.prepare(`
  SELECT e.*, u.display_name FROM enrollments e
  JOIN users u ON u.id = e.user_id
  WHERE e.track = ?
`);
const insertEnrollmentStmt = db.prepare(`
  INSERT INTO enrollments (user_id, track, status, routine_mode, rest_days, start_date, current_day, current_streak)
  VALUES (?, ?, 'active', ?, ?, ?, 1, 0)
`);
// Same-day check-in submission: never touches last_rollover_date (that's the
// rollover engine's own bookkeeping column).
const eliminateAfterCheckinStmt = db.prepare(`
  UPDATE enrollments
     SET status = 'eliminated', current_day = ?, eliminated_at = ?, cooldown_until = ?,
         updated_at = datetime('now')
   WHERE id = ?
`);
const advanceAfterCheckinStmt = db.prepare(`
  UPDATE enrollments
     SET current_day = ?, current_streak = ?, status = ?, completed_at = ?,
         updated_at = datetime('now')
   WHERE id = ?
`);
// Rollover engine: also stamps last_rollover_date for its own idempotency check.
const eliminateAfterRolloverStmt = db.prepare(`
  UPDATE enrollments
     SET status = 'eliminated', current_day = ?, eliminated_at = ?, cooldown_until = ?,
         last_rollover_date = ?, updated_at = datetime('now')
   WHERE id = ?
`);
const advanceAfterRolloverStmt = db.prepare(`
  UPDATE enrollments
     SET current_day = ?, current_streak = ?, status = ?, completed_at = ?,
         last_rollover_date = ?, updated_at = datetime('now')
   WHERE id = ?
`);

export function findActiveByUserId(userId) {
  return findActiveByUserIdStmt.get(userId);
}
export function findLatestEliminatedByUserId(userId) {
  return findLatestEliminatedByUserIdStmt.get(userId);
}
export function findById(id) {
  return findByIdStmt.get(id);
}
export function findAllActive() {
  return findAllActiveStmt.all();
}
export function findAllByTrackWithOwnerName(track) {
  return findAllByTrackWithOwnerNameStmt.all(track);
}
export function insertEnrollment({ userId, track, routineMode, restDays, startDate }) {
  return insertEnrollmentStmt.run(userId, track, routineMode, restDays, startDate);
}
export function eliminateAfterCheckin({ id, currentDay, eliminatedAt, cooldownUntil }) {
  return eliminateAfterCheckinStmt.run(currentDay, eliminatedAt, cooldownUntil, id);
}
export function advanceAfterCheckin({ id, currentDay, currentStreak, status, completedAt }) {
  return advanceAfterCheckinStmt.run(currentDay, currentStreak, status, completedAt, id);
}
export function eliminateAfterRollover({ id, currentDay, eliminatedAt, cooldownUntil, lastRolloverDate }) {
  return eliminateAfterRolloverStmt.run(currentDay, eliminatedAt, cooldownUntil, lastRolloverDate, id);
}
export function advanceAfterRollover({ id, currentDay, currentStreak, status, completedAt, lastRolloverDate }) {
  return advanceAfterRolloverStmt.run(currentDay, currentStreak, status, completedAt, lastRolloverDate, id);
}
