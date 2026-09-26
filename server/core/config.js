// Typed environment config. Every env var the app reads is declared here and
// nowhere else, so there is exactly one place to look for "what does this app
// need to boot".
//
// Doc 07 (timezone): ROLLOVER_TZ is THE single source of truth for every
// "what day is it / has this day ended" calculation. Nothing else may read
// process.env for a timezone. The v2 upgrade (per-user timezones) replaces the
// reader behind this one seam.
import 'dotenv/config';

// Fails at boot rather than at the first request that needs the value. A server
// that starts without a DATABASE_URL only appears healthy.
function required(key) {
  const value = process.env[key];
  if (!value || value.trim() === '') {
    throw new Error(
      `Missing required environment variable: ${key}. Copy .env.example to .env and fill it in.`
    );
  }
  return value;
}

function optional(key, fallback) {
  const value = process.env[key];
  return value && value.trim() !== '' ? value : fallback;
}

function optionalInt(key, fallback) {
  const raw = process.env[key];
  if (!raw || raw.trim() === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Environment variable ${key} must be an integer, got: ${raw}`);
  }
  return parsed;
}

export const config = {
  env: optional('NODE_ENV', 'development'),
  port: optionalInt('API_PORT', 5174),
  appUrl: optional('APP_URL', 'http://localhost:5173'),

  databaseUrl: required('DATABASE_URL'),

  jwtSecret: required('JWT_SECRET'),
  jwtExpiry: optional('JWT_EXPIRES_IN', '7d'),

  // Doc 07: the nightly sweep runs at 00:15 in this timezone. The 15-minute
  // grace stops the job beating an on-time, last-second honest check-in.
  rolloverTz: optional('ROLLOVER_TZ', 'Asia/Kolkata'),
  rolloverCron: optional('ROLLOVER_CRON', '15 0 * * *'),
};

export const isProduction = config.env === 'production';

// A placeholder secret is survivable in dev and a breach in production.
if (isProduction && config.jwtSecret.includes('change-me')) {
  throw new Error('JWT_SECRET is still the placeholder value. Set a real secret before running in production.');
}
