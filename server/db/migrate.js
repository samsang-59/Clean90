// Runs db/schema.sql against DATABASE_URL.  `npm run db:migrate`
//
// Not a migration *framework* — v1 has one schema file that is the whole truth.
// Versioned migrations arrive when there is production data worth preserving.
//
// Pass --drop to wipe the schema first (a clean rebuild while iterating on DDL).
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, closePool } from '../db.js';
import { config, isProduction } from '../core/config.js';

const here = dirname(fileURLToPath(import.meta.url));
const shouldDrop = process.argv.includes('--drop');

async function main() {
  if (shouldDrop) {
    // Irreversible: destroys every table and all their data.
    if (isProduction) {
      throw new Error('Refusing to run --drop with NODE_ENV=production.');
    }
    console.log('[migrate] --drop: rebuilding schema "public" from empty');
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  }

  const sql = await readFile(join(here, 'schema.sql'), 'utf8');
  if (!sql.trim()) {
    throw new Error('db/schema.sql is empty — write the DDL first (Doc 03).');
  }

  // One transaction: a half-applied schema is worse than none.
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

  const { rows } = await pool.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' ORDER BY table_name`
  );
  console.log(`[migrate] applied schema.sql to ${config.databaseUrl.split('/').pop()}`);
  console.log(`[migrate] tables (${rows.length}): ${rows.map((r) => r.table_name).join(', ')}`);
}

main()
  .catch((err) => {
    // 42P07 = duplicate_table. Almost always means "already migrated", so say
    // that rather than leaving the reader with a raw Postgres error.
    if (err.code === '42P07') {
      console.error('[migrate] the schema is already applied — nothing to do.');
      console.error('[migrate] to rebuild it from empty (DESTROYS ALL DATA): npm run db:reset');
      process.exitCode = 1;
      return;
    }
    console.error('[migrate] FAILED:', err.message);
    process.exitCode = 1;
  })
  .finally(closePool);
