// Typed config from environment — Phase 1.
// Loads .env from the project root first (where the README puts it), then a server/.env
// if present. Centralizing here means no scattered process.env reads.
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url)); // .../server/core
dotenv.config({ path: join(__dirname, '..', '..', '.env') }); // project root .env
dotenv.config({ path: join(__dirname, '..', '.env') });       // optional server/.env

const nodeEnv = process.env.NODE_ENV || 'development';

// JWT_SECRET must be real in production. Previously an unset secret silently
// fell back to 'dev-insecure-change-me', which would sign every production
// token with a value published in this repo (findings §11). Now it fails at
// boot — loudly, before a single token is issued.
const DEV_JWT_SECRET = 'dev-insecure-change-me';
const jwtSecret = process.env.JWT_SECRET || null;
if (nodeEnv === 'production' && (!jwtSecret || jwtSecret === DEV_JWT_SECRET)) {
  throw new Error('JWT_SECRET must be set to a real secret when NODE_ENV=production');
}

export const config = {
  nodeEnv,
  apiPort: Number(process.env.API_PORT) || 5174,
  // Absolute path to the SQLite file. Defaults to server/data/executioncamp.sqlite.
  // Overridable so tests can use a throwaway DB (and Phase 6 can point at a
  // persistent-disk location in production) without touching the dev database.
  dbFile: process.env.DB_FILE || null,
  // Guarded above: the insecure fallback exists for local dev only.
  jwtSecret: jwtSecret || DEV_JWT_SECRET,
  // How long a second writer waits for the SQLite write lock before erroring.
  dbBusyTimeoutMs: Number(process.env.DB_BUSY_TIMEOUT_MS) || 5000,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  // THE app-wide calendar timezone. Deliberate product rule (findings §7):
  // "today" is one shared server-side calendar day for everyone, not each
  // user's local day, so day boundaries, streaks, eliminations and the 14-day
  // cooldown are identical for every participant and the nightly rollover has a
  // single unambiguous cutoff. A user in a distant timezone may see their
  // evening check-in land on the next/previous camp day — accepted, and stated
  // in core/time.js. Per-user timezones would mean storing users.timezone and
  // running rollover per zone; explicitly out of scope for v1.
  rolloverTz: process.env.ROLLOVER_TZ || 'Asia/Kolkata',
  rolloverCron: process.env.ROLLOVER_CRON || '5 0 * * *',
  appUrl: process.env.APP_URL || 'http://localhost:5173',
};
