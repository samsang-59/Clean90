// The shared Postgres connection pool — Doc 08 §3.
//
// Every repository imports `pool` for single queries, and checks out a `client`
// from it (pool.connect()) when it needs a transaction. This file is the only
// place a connection is configured.
import pg from 'pg';
import { config } from './core/config.js';

const { Pool } = pg;

// Doc 03 stores start_date as DATE. node-postgres parses DATE into a JS Date at
// local midnight by default, which drifts by a day in some timezones and would
// corrupt `day_number = today - start_date + 1` — the core of the cheat-day
// invariant. Returning the raw 'YYYY-MM-DD' string keeps day math exact.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

// An idle client erroring (network drop, server restart) emits here. Without a
// listener Node treats it as an unhandled error event and kills the process.
pool.on('error', (err) => {
  console.error('[db] unexpected idle client error:', err.message);
});

// Boot check: proves the credentials and database actually work, instead of
// letting the first real request discover it.
export async function verifyConnection() {
  const result = await pool.query('SELECT current_database() AS db, version() AS version');
  return result.rows[0];
}

export async function closePool() {
  await pool.end();
}

export default pool;
