// Typed config from environment — Phase 1.
// Loads .env from the project root first (where the README puts it), then a server/.env
// if present. Centralizing here means no scattered process.env reads.
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url)); // .../server/core
dotenv.config({ path: join(__dirname, '..', '..', '.env') }); // project root .env
dotenv.config({ path: join(__dirname, '..', '.env') });       // optional server/.env

export const config = {
  apiPort: Number(process.env.API_PORT) || 5174,
  // Absolute path to the SQLite file. Defaults to server/data/executioncamp.sqlite.
  // Overridable so tests can use a throwaway DB (and Phase 6 can point at a
  // persistent-disk location in production) without touching the dev database.
  dbFile: process.env.DB_FILE || null,
  jwtSecret: process.env.JWT_SECRET || 'dev-insecure-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  rolloverTz: process.env.ROLLOVER_TZ || 'Asia/Kolkata',
  rolloverCron: process.env.ROLLOVER_CRON || '5 0 * * *',
  appUrl: process.env.APP_URL || 'http://localhost:5173',
};
