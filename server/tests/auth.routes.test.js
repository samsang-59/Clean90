// Phase 1 exit tests (Doc 09) — the auth slice over real HTTP.
//
// Supertest drives the exported `app` directly: no port is bound and no
// scheduler runs, but every layer is exercised for real — router, validator,
// controller, service, repository, Postgres.
import request from 'supertest';
import { app } from '../index.js';
import { resetUserData, pool } from './helpers/db.js';
import { signToken } from '../core/auth.js';

const AUTH = '/api/v1/auth';

const ALICE = {
  email: 'alice@example.com',
  username: 'Alice Smith',
  password: 'password123',
  display_name: 'Alice',
};

beforeEach(resetUserData);
afterAll(async () => {
  await resetUserData();
  await pool.end();
});

describe('POST /auth/register', () => {
  test('creates an account and returns a token', async () => {
    const res = await request(app).post(`${AUTH}/register`).send(ALICE);

    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toEqual({
      id: expect.any(Number),
      email: ALICE.email,
      username: ALICE.username,
      display_name: ALICE.display_name,
    });
  });

  test('username is optional — it is a real name, not an identity', async () => {
    const { username, ...withoutName } = ALICE;
    const res = await request(app).post(`${AUTH}/register`).send(withoutName);

    expect(res.status).toBe(201);
    expect(res.body.user.username).toBeNull();
  });

  test('the password is never stored in plain text', async () => {
    await request(app).post(`${AUTH}/register`).send(ALICE);

    const { rows } = await pool.query(
      'SELECT password_hash FROM "user" WHERE lower(email) = lower($1)',
      [ALICE.email]
    );
    expect(rows[0].password_hash).not.toBe(ALICE.password);
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$10\$/); // bcrypt, cost 10
  });

  test('no response ever carries the password or its hash', async () => {
    const first = await request(app).post(`${AUTH}/register`).send(ALICE);
    const dupe = await request(app).post(`${AUTH}/register`).send(ALICE);
    const login = await request(app)
      .post(`${AUTH}/login`)
      .send({ email: ALICE.email, password: ALICE.password });

    for (const res of [first, dupe, login]) {
      const body = JSON.stringify(res.body);
      expect(body).not.toContain(ALICE.password);
      expect(body).not.toContain('password_hash');
      expect(body).not.toMatch(/\$2[aby]\$/);
    }
  });

  describe('conflicts', () => {
    beforeEach(async () => {
      await request(app).post(`${AUTH}/register`).send(ALICE);
    });

    test('a taken email is a 409 naming the email field', async () => {
      const res = await request(app)
        .post(`${AUTH}/register`)
        .send({ ...ALICE, display_name: 'SomeoneElse' });

      expect(res.status).toBe(409);
      expect(res.body.field).toBe('email');
    });

    test('email uniqueness ignores case', async () => {
      const res = await request(app)
        .post(`${AUTH}/register`)
        .send({ ...ALICE, email: 'ALICE@EXAMPLE.COM', display_name: 'SomeoneElse' });

      expect(res.status).toBe(409);
      expect(res.body.field).toBe('email');
    });

    test('a taken display_name is a 409 naming that field', async () => {
      const res = await request(app)
        .post(`${AUTH}/register`)
        .send({ ...ALICE, email: 'different@example.com' });

      expect(res.status).toBe(409);
      expect(res.body.field).toBe('display_name');
    });

    test('display_name uniqueness ignores case', async () => {
      const res = await request(app)
        .post(`${AUTH}/register`)
        .send({ ...ALICE, email: 'different@example.com', display_name: 'ALICE' });

      expect(res.status).toBe(409);
      expect(res.body.field).toBe('display_name');
    });

    test('when BOTH are taken it blames the email — email is the login identity', async () => {
      const res = await request(app).post(`${AUTH}/register`).send(ALICE);

      expect(res.status).toBe(409);
      expect(res.body.field).toBe('email');
    });

    test('two people are allowed the same real name', async () => {
      const res = await request(app)
        .post(`${AUTH}/register`)
        .send({ ...ALICE, email: 'other@example.com', display_name: 'Other' });

      expect(res.status).toBe(201);
      expect(res.body.user.username).toBe(ALICE.username);
    });
  });

  describe('validation (Doc 05) — rejected before any controller runs', () => {
    test.each([
      ['password under 8 characters', { ...ALICE, password: 'short' }],
      ['malformed email', { ...ALICE, email: 'not-an-email' }],
      ['display_name under 3', { ...ALICE, display_name: 'ab' }],
      ['display_name over 30', { ...ALICE, display_name: 'a'.repeat(31) }],
      ['missing email', { password: 'password123', display_name: 'Alice' }],
      ['missing password', { email: 'a@example.com', display_name: 'Alice' }],
    ])('400 on %s', async (_label, body) => {
      const res = await request(app).post(`${AUTH}/register`).send(body);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    test.each([
      ['an unknown field', { ...ALICE, is_admin: true }],
      ['a server-derived id', { ...ALICE, id: 999 }],
    ])('400 rejects %s — .strict() stops smuggling', async (_label, body) => {
      const res = await request(app).post(`${AUTH}/register`).send(body);
      expect(res.status).toBe(400);
    });

    test('a rejected request writes nothing', async () => {
      await request(app).post(`${AUTH}/register`).send({ ...ALICE, password: 'short' });

      const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM "user"');
      expect(rows[0].n).toBe(0);
    });
  });
});

describe('POST /auth/login', () => {
  beforeEach(async () => {
    await request(app).post(`${AUTH}/register`).send(ALICE);
  });

  test('correct credentials return 200 and a token', async () => {
    const res = await request(app)
      .post(`${AUTH}/login`)
      .send({ email: ALICE.email, password: ALICE.password });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user.display_name).toBe(ALICE.display_name);
  });

  test('email is case-insensitive', async () => {
    const res = await request(app)
      .post(`${AUTH}/login`)
      .send({ email: 'ALICE@EXAMPLE.COM', password: ALICE.password });

    expect(res.status).toBe(200);
  });

  // THE anti-enumeration test. If this ever fails, the endpoint has become a
  // tool for discovering which email addresses have accounts.
  test('a wrong password and an unknown email are INDISTINGUISHABLE', async () => {
    const wrongPassword = await request(app)
      .post(`${AUTH}/login`)
      .send({ email: ALICE.email, password: 'wrongpassword' });

    const unknownEmail = await request(app)
      .post(`${AUTH}/login`)
      .send({ email: 'nobody@example.com', password: 'wrongpassword' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.field).toBeUndefined();
  });

  test('a short password fails as a credential, NOT as a validation error', async () => {
    // Doc 05: login must not re-enforce the 8-char policy, or a short guess
    // would fail differently from a long one and leak the rule.
    const res = await request(app)
      .post(`${AUTH}/login`)
      .send({ email: ALICE.email, password: 'abc' });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });

  test('an empty password is still rejected at the boundary', async () => {
    const res = await request(app)
      .post(`${AUTH}/login`)
      .send({ email: ALICE.email, password: '' });

    expect(res.status).toBe(400);
  });
});

describe('requireAuth — the guard Phase 2 depends on', () => {
  // No protected route exists yet, so mount a probe to prove the middleware
  // actually works before Phase 2 relies on it.
  let probe;

  beforeAll(async () => {
    const express = (await import('express')).default;
    const { requireAuth } = await import('../middleware/auth.js');
    probe = express();
    probe.get('/probe', requireAuth, (req, res) => res.json({ userId: req.userId }));
  });

  test('a valid token is accepted and req.userId is set', async () => {
    const reg = await request(app).post(`${AUTH}/register`).send(ALICE);
    const res = await request(probe).get('/probe').set('Authorization', `Bearer ${reg.body.token}`);

    expect(res.status).toBe(200);
    expect(res.body.userId).toBe(reg.body.user.id);
  });

  test.each([
    ['no Authorization header', null, 'NO_TOKEN'],
    ['the word Bearer with nothing after it', 'Bearer', 'NO_TOKEN'],
    ['a token with no Bearer prefix', 'sometoken', 'NO_TOKEN'],
    ['the wrong scheme', 'Basic abc123', 'NO_TOKEN'],
    ['a garbage token', 'Bearer not-a-real-token', 'BAD_TOKEN'],
  ])('401 on %s', async (_label, header, code) => {
    const req = request(probe).get('/probe');
    if (header) req.set('Authorization', header);
    const res = await req;

    expect(res.status).toBe(401);
    expect(res.body.code).toBe(code);
  });

  test('a token signed with the wrong secret is rejected', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const forged = jwt.sign({ user_id: 1 }, 'not-the-real-secret', { expiresIn: '7d' });
    const res = await request(probe).get('/probe').set('Authorization', `Bearer ${forged}`);

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('BAD_TOKEN');
  });

  test('an expired token is rejected', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const { config } = await import('../core/config.js');
    const expired = jwt.sign({ user_id: 1 }, config.jwtSecret, { expiresIn: '-1s' });
    const res = await request(probe).get('/probe').set('Authorization', `Bearer ${expired}`);

    expect(res.status).toBe(401);
  });

  test('the token payload carries only user_id — a JWT is readable by anyone', async () => {
    const token = signToken(42);
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());

    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'user_id']);
    expect(payload.email).toBeUndefined();
  });
});
