// Test helpers for talking to the real database.
//
// These tests run against the SAME Postgres the app uses — not a mock. A mocked
// pg would happily accept SQL the real server rejects, so the constraints that
// carry this app's invariants would go untested.
import { pool } from '../../db.js';

/** Wipe user-generated data between tests. Reference data (track, ruleset,
 *  phase_rule) is left alone — it is seeded once and never written by the app. */
export async function resetUserData() {
  await pool.query(`
    TRUNCATE all_task_detail, checkin, rest_day, enrollment, "user"
    RESTART IDENTITY CASCADE
  `);
}

export { pool };
