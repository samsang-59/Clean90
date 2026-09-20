// Model — the `enrollments` table: one row per RUN (attempt). A user may have
// many runs over time, but only ONE 'active' at a time (enforced by the
// partial unique index below). [P2]
import {
  TRACKS,
  ENROLLMENT_STATUSES,
  ROUTINE_MODES,
  TOTAL_DAYS,
  sqlList,
} from '../engine/phases.js';
import { ensureTable } from './tableUtils.js';

// CHECK constraints (findings §1, §2): track/status/routine_mode may only hold
// the exact words the domain defines — a typo like 'Active' is now rejected by
// the DB instead of quietly slipping past the one-active-run index (SQLite text
// comparison is case-sensitive). current_day stays inside the 90-day window and
// current_streak can never go negative, whichever write path touches them.
const CREATE_ENROLLMENTS = `
  CREATE TABLE IF NOT EXISTS enrollments (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    track              TEXT    NOT NULL CHECK (track IN (${sqlList(TRACKS)})),
    status             TEXT    NOT NULL DEFAULT 'active'
                                        CHECK (status IN (${sqlList(ENROLLMENT_STATUSES)})),
    routine_mode       TEXT             CHECK (routine_mode IS NULL
                                               OR routine_mode IN (${sqlList(ROUTINE_MODES)})),
    rest_days          TEXT,
    start_date         TEXT    NOT NULL,
    current_day        INTEGER NOT NULL DEFAULT 1
                                        CHECK (current_day BETWEEN 1 AND ${TOTAL_DAYS}),
    current_streak     INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
    last_rollover_date TEXT,
    eliminated_at      TEXT,
    cooldown_until     TEXT,
    completed_at       TEXT,
    created_at         TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at         TEXT    NOT NULL DEFAULT (datetime('now'))
  );
`;

// THE one-active-run guarantee: a partial unique index. A second active insert
// fails at the DB level, so the controller's friendly 409 is belt AND suspenders.
const CREATE_ENROLLMENT_INDEXES = `
  CREATE UNIQUE INDEX IF NOT EXISTS idx_enrollments_one_active
    ON enrollments (user_id) WHERE status = 'active';
  CREATE INDEX IF NOT EXISTS idx_enrollments_track_status ON enrollments (track, status);
  CREATE INDEX IF NOT EXISTS idx_enrollments_user         ON enrollments (user_id);
`;

export function createEnrollmentsTable(db) {
  ensureTable(db, {
    name: 'enrollments',
    createSql: CREATE_ENROLLMENTS,
    indexSql: CREATE_ENROLLMENT_INDEXES,
    marker: 'CHECK (current_streak >= 0)',
  });
}
