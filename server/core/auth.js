// Password hashing + JWT minting. Library calls only — no business logic.
// Doc 07: salt rounds 10; JWT payload is { user_id } and NOTHING else.
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from './config.js';

// Doc 07 pins this at 10. Changing it silently re-tunes login cost for every
// user, so it is a constant here rather than a config knob.
const SALT_ROUNDS = 10;

export async function hashPassword(plain) {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

// Doc 07: the payload carries ONLY user_id.
// A JWT is signed, not encrypted — anyone holding the token can base64-decode
// and read the payload. So the login identity (email) must never sit in it.
// user_id is permanent (email can change in v2) and every protected route
// already queries by user_id, so this costs no extra lookup.
export function signToken(userId) {
  return jwt.sign({ user_id: userId }, config.jwtSecret, {
    expiresIn: config.jwtExpiry,
  });
}

// Returns the decoded payload, or null on any failure (bad signature, expired,
// malformed). Returning null rather than throwing keeps the auth middleware a
// simple if-check.
export function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwtSecret);
  } catch {
    return null;
  }
}
