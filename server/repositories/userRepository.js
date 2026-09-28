// user.repo — the ONLY place `"user"` SQL is written (Doc 08 §2).
//
// Repositories are grouped by TABLE, not by service: every query touching the
// `user` table lives here, whoever calls it.
//
// Rules for this layer (Doc 08):
//   - every user-supplied value is a $n placeholder, never concatenated
//   - single-row reads return rows[0] || null ; multi-row return rows
//   - NEVER return password_hash to a caller that doesn't need it
//   - "user" must be double-quoted — it's a reserved word in Postgres
import { pool } from '../db.js';

/**
 * Fetch one user by email, for login.
 *
 * Must match case-insensitively, the same way the `user_email_unique` index
 * does — someone who registered as 'Sangram@x.com' has to be found when they
 * type 'sangram@x.com'.
 *
 * Returns the FULL row including password_hash, because login needs it to
 * bcrypt-compare. The service must not pass that field onward.
 *
 * @param {string} email
 * @returns {Promise<object|null>} the user row, or null if no such email
 */
export async function findUserByEmail(email) {
  // TODO
  const result = await pool.query('SELECT * FROM "user" WHERE lower(email) = lower($1)' , [email]);
  return result.rows[0] || null;
}

/**
 * Create a new account.
 *
 * RETURNING hands back the columns of the row just created — including the
 * database-generated id, which the service needs to mint the JWT. That saves a
 * second SELECT.
 *
 * Return id, email, username and display_name. NOT password_hash — it has no
 * business leaving this function.
 *
 * @param {{email: string, username: string|null, password_hash: string, display_name: string}} user
 * @returns {Promise<object>} { id, email, username, display_name }
 */
export async function insertUser({ email, username, password_hash, display_name }) {

  const result = await pool.query(`INSERT INTO "user" (email , username , password_hash , display_name)
  VALUES ($1 , $2 , $3 , $4)
  RETURNING id , email , username , display_name` , [email , username , password_hash , display_name])
  return result.rows[0];
}

// fetch on user by display_name , for the registration pre-check

export async function findUserByDisplayName(displayName){
  const result = await pool.query('SELECT * FROM "user" WHERE lower(display_name) = lower($1)' , [displayName])
  return result.rows[0] || null;
}