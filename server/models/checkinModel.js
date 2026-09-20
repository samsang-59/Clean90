// Model — the `checkins` table: one row per (enrollment, day_number, task).
// Single-track run = 1 row/day; ALL = up to 3 rows/day (one per task).
// proof_url is reserved for future proof upload; always NULL in v1. [P2]
import { TASKS, CHECKIN_STATUSES, CHECKIN_SOURCES, TOTAL_DAYS, sqlList } from '../engine/phases.js';
import { ensureTable } from './tableUtils.js';

// CHECK constraints (findings §1, §2): task/status/source are restricted to the
// exact domain words. 'rest' is legal here but NOT in checkinValidator — it is
// written only by the rollover engine for an excused workout day.
const CREATE_CHECKINS = `
  CREATE TABLE IF NOT EXISTS checkins (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
    day_number    INTEGER NOT NULL CHECK (day_number BETWEEN 1 AND ${TOTAL_DAYS}),
    date          TEXT    NOT NULL,
    task          TEXT    NOT NULL CHECK (task   IN (${sqlList(TASKS)})),
    status        TEXT    NOT NULL CHECK (status IN (${sqlList(CHECKIN_STATUSES)})),
    source        TEXT    NOT NULL DEFAULT 'user'
                                   CHECK (source IN (${sqlList(CHECKIN_SOURCES)})),
    note          TEXT,
    proof_url     TEXT,
    created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
  );
`;

// At most one check-in per task per day — makes submit an upsert and blocks
// double logging.
const CREATE_CHECKIN_INDEXES = `
  CREATE UNIQUE INDEX IF NOT EXISTS idx_checkins_day_task
    ON checkins (enrollment_id, day_number, task);
  CREATE INDEX IF NOT EXISTS idx_checkins_enrollment ON checkins (enrollment_id);
`;

export function createCheckinsTable(db) {
  ensureTable(db, {
    name: 'checkins',
    createSql: CREATE_CHECKINS,
    indexSql: CREATE_CHECKIN_INDEXES,
    marker: 'CHECK (task   IN',
  });
}
