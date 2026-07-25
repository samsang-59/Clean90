// Database layer — Phase 1: users. Phase 2: enrollments + checkins.
// Opens SQLite, sets pragmas, creates all three tables + indexes (02-models.md).
// No migrations by design (01 §1) — tables are created here with IF NOT EXISTS.
// Uses Node's built-in node:sqlite.
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { config } from './core/config.js';

const __dirname = dirname(fileURLToPath(import.meta.url)); // .../server
// config.dbFile (DB_FILE env) lets tests/prod point elsewhere; default is server/data/.
const dbFile = config.dbFile || join(__dirname, 'data', 'executioncamp.sqlite');
mkdirSync(dirname(dbFile), { recursive: true });

const db = new DatabaseSync(dbFile);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name  TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// enrollments — one row per RUN (attempt). A user may have many runs over time,
// but only ONE 'active' at a time (enforced by the partial unique index below).
// Calendar dates are 'YYYY-MM-DD' computed in Node in the server TZ (02-models §1),
// never via SQLite datetime('now') (that's UTC).
db.exec(`
  CREATE TABLE IF NOT EXISTS enrollments (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    track              TEXT    NOT NULL,
    status             TEXT    NOT NULL DEFAULT 'active',
    routine_mode       TEXT,
    rest_days          TEXT,
    start_date         TEXT    NOT NULL,
    current_day        INTEGER NOT NULL DEFAULT 1,
    current_streak     INTEGER NOT NULL DEFAULT 0,
    last_rollover_date TEXT,
    eliminated_at      TEXT,
    cooldown_until     TEXT,
    completed_at       TEXT,
    created_at         TEXT    NOT NULL DEFAULT (datetime('now'))
  );
`);

// THE one-active-run guarantee: a partial unique index. A second active insert fails
// at the DB level, so the controller's friendly 409 is belt AND suspenders (02-models §3).
db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_enrollments_one_active
    ON enrollments (user_id) WHERE status = 'active';
  CREATE INDEX IF NOT EXISTS idx_enrollments_track_status ON enrollments (track, status);
  CREATE INDEX IF NOT EXISTS idx_enrollments_user         ON enrollments (user_id);
`);

// checkins — one row per (enrollment, day_number, task).
// Single-track run = 1 row/day; ALL = up to 3 rows/day (one per task).
// proof_url is reserved for future proof upload; always NULL in v1.
db.exec(`
  CREATE TABLE IF NOT EXISTS checkins (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
    day_number    INTEGER NOT NULL,
    date          TEXT    NOT NULL,
    task          TEXT    NOT NULL,
    status        TEXT    NOT NULL,
    source        TEXT    NOT NULL DEFAULT 'user',
    note          TEXT,
    proof_url     TEXT,
    created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
  );
`);

// At most one check-in per task per day — makes submit an upsert and blocks double logging.
db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_checkins_day_task
    ON checkins (enrollment_id, day_number, task);
  CREATE INDEX IF NOT EXISTS idx_checkins_enrollment ON checkins (enrollment_id);
`);

export default db;
