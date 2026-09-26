// Smoke test for the Phase 0 scaffold: proves Jest runs ESM imports (Doc 02's
// flagged gotcha) and that the auth helpers honour their Doc 07 contracts.
import { hashPassword, verifyPassword, signToken, verifyToken } from '../core/auth.js';

describe('password hashing', () => {
  test('a correct password verifies, a wrong one does not', async () => {
    const hash = await hashPassword('correct-horse-battery');
    expect(hash).not.toBe('correct-horse-battery');
    await expect(verifyPassword('correct-horse-battery', hash)).resolves.toBe(true);
    await expect(verifyPassword('wrong-password', hash)).resolves.toBe(false);
  });

  test('uses salt rounds 10 (Doc 07)', async () => {
    const hash = await hashPassword('x');
    // bcrypt hash format: $2a$<rounds>$<salt+digest>
    expect(hash.split('$')[2]).toBe('10');
  });
});

describe('jwt', () => {
  test('round-trips the user id', () => {
    const payload = verifyToken(signToken(42));
    expect(payload.user_id).toBe(42);
  });

  test('payload carries ONLY user_id (Doc 07 — no email, it is readable)', () => {
    const payload = verifyToken(signToken(42));
    // iat/exp are added by the signer itself; nothing else may be present.
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'user_id']);
  });

  test('a tampered or garbage token returns null, never throws', () => {
    expect(verifyToken('not-a-token')).toBeNull();
    expect(verifyToken(signToken(1) + 'x')).toBeNull();
  });
});
