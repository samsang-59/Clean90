// Database layer — opens SQLite, sets pragmas, and runs each table's model to
// create it (IF NOT EXISTS). No migrations by design (01 §1).
// Uses Node's built-in node:sqlite.
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { config } from './core/config.js';
import { createUsersTable } from './models/userModel.js';
import { createEnrollmentsTable } from './models/enrollmentModel.js';
import { createCheckinsTable } from './models/checkinModel.js';

const __dirname = dirname(fileURLToPath(import.meta.url)); // .../server
// config.dbFile (DB_FILE env) lets tests/prod point elsewhere; default is server/data/.
const dbFile = config.dbFile || join(__dirname, 'data', 'executioncamp.sqlite');
mkdirSync(dirname(dbFile), { recursive: true });

const db = new DatabaseSync(dbFile);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');
// SQLite allows exactly one writer at a time. Without a busy timeout the second
// writer fails instantly with SQLITE_BUSY, so two check-ins landing in the same
// millisecond would turn into a random 500. With it, the loser waits its turn.
// (Scale findings §1.)
db.exec(`PRAGMA busy_timeout = ${config.dbBusyTimeoutMs}`);

createUsersTable(db);
createEnrollmentsTable(db);
createCheckinsTable(db);

// withTransaction(fn) — runs fn inside BEGIN/COMMIT, rolling back if it throws.
// Any multi-statement write that must be all-or-nothing goes through this
// (findings §4): e.g. "insert the check-in AND advance the enrollment" must
// never half-apply and leave current_day/current_streak disagreeing with the
// check-in rows they were computed from.
// node:sqlite is synchronous, so `fn` must be synchronous too — no awaits inside.
export function withTransaction(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export default db;
