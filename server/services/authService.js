// auth.service — register and login (Doc 07).
//
// Services NEVER throw for a handled failure (Doc 07 §2). They return a result
// object and let the controller map it to an HTTP status:
//     { ok: true, ... }                          success
//     { ok: false, field: 'email' }              a handled conflict
//
// This layer owns the business logic, the bcrypt calls and the JWT minting.
// It never writes SQL (that's the repository) and never touches req/res
// (that's the controller).
import { findUserByDisplayName, findUserByEmail, insertUser } from '../repositories/userRepository.js';
import { hashPassword, verifyPassword, signToken } from '../core/auth.js';

// Postgres unique-violation. The DB is the real guarantee behind every
// "must be unique" rule; the pre-check below is only for a nicer message.
const UNIQUE_VIOLATION = '23505';

// These strings MUST match the index names in db/schema.sql exactly, or the
// race-condition mapping below silently fails and the user gets a 500.
const EMAIL_INDEX = 'user_email_unique';
const DISPLAY_NAME_INDEX = 'user_display_name_unique';

/**
 * Create an account and return a token for it.
 *
 * @param {{email: string, username?: string, password: string, display_name: string}} body
 *        Already validated by authValidator — shape is guaranteed.
 * @returns {Promise<{ok: true, token: string, user: object} | {ok: false, field: 'email'|'display_name'}>}
 */
export async function register({ email, username, password, display_name }) {

  const existingUser = await findUserByEmail(email);
  if(existingUser){
    return { ok: false, field: 'email' }
  }

  const existingName = await findUserByDisplayName(display_name);
  if(existingName){
    return { ok: false, field: 'display_name' }
  }

  try{
    const password_hash = await hashPassword(password);
    const user = await insertUser({email , username , password_hash , display_name});
    const token = signToken(user.id);
    return {ok: true , token , user};
  } catch (err) {
  if (err.code === UNIQUE_VIOLATION && err.constraint === EMAIL_INDEX) {
    return { ok: false, field: 'email' };
  }
  if (err.code === UNIQUE_VIOLATION && err.constraint === DISPLAY_NAME_INDEX) {
    return { ok: false, field: 'display_name' };
  }
  throw err;
}

  
}

/**
 * Verify credentials and return a token.
 *
 * @param {{email: string, password: string}} body
 * @returns {Promise<{ok: true, token: string, user: object} | {ok: false}>}
 */
export async function login({ email, password }) {

  const user = await findUserByEmail(email);
  if(!user){
    return {ok: false};
  }

  const valid = await verifyPassword(password , user.password_hash);
  if(!valid){
    return {ok: false};
  }
  const token = signToken(user.id);
  return {ok: true , token , 
    user: { id: user.id, email: user.email, username: user.username, display_name: user.display_name }
  };

}
