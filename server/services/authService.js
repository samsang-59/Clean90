// Service — auth business logic. [P1]
import { hashPassword, verifyPassword, signToken } from '../core/auth.js';
import * as userRepository from '../repositories/userRepository.js';

export class EmailTakenError extends Error {}

export async function registerUser({ email, password, displayName }) {
  const normalizedEmail = email.toLowerCase();
  if (userRepository.findByEmail(normalizedEmail)) {
    throw new EmailTakenError('Email already registered');
  }
  const hash = await hashPassword(password);
  try {
    const info = userRepository.insertUser(normalizedEmail, hash, displayName);
    const user = userRepository.findById(info.lastInsertRowid);
    return { token: signToken({ userId: user.id }), user };
  } catch (err) {
    // belt-and-suspenders: a race between the check above and this insert
    if (String(err.message).includes('UNIQUE')) {
      throw new EmailTakenError('Email already registered');
    }
    throw err;
  }
}

// Returns null on bad credentials (no such user, or wrong password) — the
// controller turns that into a 401 without leaking which one was wrong.
export async function loginUser({ email, password }) {
  const normalizedEmail = email.toLowerCase();
  const user = userRepository.findByEmail(normalizedEmail);
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return null;
  }
  return { token: signToken({ userId: user.id }), user };
}
