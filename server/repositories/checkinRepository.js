// Repository — the only place `checkins` SQL is written. [P2, extended P3]
import db from '../db.js';

const findAllByEnrollmentIdStmt = db.prepare(
  `SELECT * FROM checkins WHERE enrollment_id = ? ORDER BY day_number, task`
);
const countOffInPhaseStmt = db.prepare(`
  SELECT COUNT(*) AS n FROM checkins
  WHERE enrollment_id = ? AND task = ? AND status = 'off'
    AND day_number BETWEEN ? AND ? AND day_number <= ?
`);
const findOneStmt = db.prepare(
  `SELECT * FROM checkins WHERE enrollment_id = ? AND day_number = ? AND task = ?`
);
// Upsert: the UNIQUE(enrollment_id, day_number, task) index makes re-logging today's
// task an overwrite (source flips back to 'user' if it was an auto-off).
const upsertStmt = db.prepare(`
  INSERT INTO checkins (enrollment_id, day_number, date, task, status, source, note)
  VALUES (?, ?, ?, ?, ?, 'user', ?)
  ON CONFLICT(enrollment_id, day_number, task)
  DO UPDATE SET status = excluded.status, source = 'user', note = excluded.note,
                updated_at = datetime('now')
`);
// Auto check-in (rollover). ON CONFLICT DO NOTHING: a user's own log for the
// day is never overwritten.
const insertAutoStmt = db.prepare(`
  INSERT INTO checkins (enrollment_id, day_number, date, task, status, source)
  VALUES (?, ?, ?, ?, ?, 'auto')
  ON CONFLICT(enrollment_id, day_number, task) DO NOTHING
`);

export function findAllByEnrollmentId(enrollmentId) {
  return findAllByEnrollmentIdStmt.all(enrollmentId);
}

// findAllByEnrollmentIds(ids) -> Map<enrollmentId, checkin[]>, in ONE query.
// The leaderboard used to call findAllByEnrollmentId once per run (classic N+1);
// with node:sqlite blocking the whole process on every call, that cost was paid
// by every other request too (scale findings §2, §3). The IN (...) list is built
// from integer ids we own, so there is nothing user-supplied to inject.
export function findAllByEnrollmentIds(ids) {
  const byEnrollment = new Map(ids.map((id) => [id, []]));
  if (ids.length === 0) return byEnrollment;

  const placeholders = ids.map(() => '?').join(', ');
  const rows = db
    .prepare(
      `SELECT * FROM checkins WHERE enrollment_id IN (${placeholders})
        ORDER BY enrollment_id, day_number, task`
    )
    .all(...ids);

  for (const row of rows) byEnrollment.get(row.enrollment_id).push(row);
  return byEnrollment;
}

// countOffInPhase(enrollmentId, task, firstDay, lastDay, upToDay) -> how many
// 'off' days this task has used so far within [firstDay, lastDay].
export function countOffInPhase(enrollmentId, task, firstDay, lastDay, upToDay) {
  return countOffInPhaseStmt.get(enrollmentId, task, firstDay, lastDay, upToDay).n;
}

export function findOne(enrollmentId, dayNumber, task) {
  return findOneStmt.get(enrollmentId, dayNumber, task);
}

export function upsert(enrollmentId, dayNumber, date, task, status, note) {
  return upsertStmt.run(enrollmentId, dayNumber, date, task, status, note);
}

export function insertAuto(enrollmentId, dayNumber, date, task, status) {
  return insertAutoStmt.run(enrollmentId, dayNumber, date, task, status);
}
