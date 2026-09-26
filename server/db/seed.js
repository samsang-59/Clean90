// Runs db/seed.sql against DATABASE_URL.  `npm run db:seed`
//
// Seeds the reference data the game cannot run without: the standard_90 ruleset
// with its 9 phase_rule rows, and the 5 track rows (Doc 03).
//
// Write seed.sql to be RE-RUNNABLE (ON CONFLICT DO NOTHING / DO UPDATE), so
// seeding twice is harmless.
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, closePool } from '../db.js';

const here = dirname(fileURLToPath(import.meta.url));

async function main() {
  const sql = await readFile(join(here, 'seed.sql'), 'utf8');
  if (!sql.trim()) {
    throw new Error('db/seed.sql is empty — write the seed first (Doc 03).');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  // Doc 09 exit test: 5 tracks and 9 phase rules must exist after seeding.
  const counts = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM track)      AS tracks,
      (SELECT COUNT(*) FROM ruleset)    AS rulesets,
      (SELECT COUNT(*) FROM phase_rule) AS phase_rules
  `);
  const { tracks, rulesets, phase_rules } = counts.rows[0];
  console.log(`[seed] tracks=${tracks} rulesets=${rulesets} phase_rules=${phase_rules}`);
  if (Number(tracks) !== 5 || Number(phase_rules) !== 9) {
    console.warn('[seed] WARNING: expected 5 tracks and 9 phase_rules (Doc 03).');
  }
}

main()
  .catch((err) => {
    console.error('[seed] FAILED:', err.message);
    process.exitCode = 1;
  })
  .finally(closePool);
