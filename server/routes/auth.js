// Auth routes — Phase 1.  POST /register, POST /login, GET /me
// See docs/plans/03-controllers.md (AuthController) + 05-schemas.md.
import { Router } from 'express';
import { z } from 'zod';
import db from '../db.js';
import { hashPassword, verifyPassword, signToken } from '../core/auth.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const registerInput = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
  displayName: z.string().trim().min(1).max(60),
});
const loginInput = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
});

// Shape a DB row into the safe API user (camelCase, never the password hash).
function safeUser(u) {
  return { id: u.id, email: u.email, displayName: u.display_name, createdAt: u.created_at };
}

// POST /register
router.post('/register', async (req, res, next) => {
  const parsed = registerInput.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten().fieldErrors });
  }
  try {
    const email = parsed.data.email.toLowerCase();
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      return res.status(409).json({ error: 'Email already registered', code: 'EMAIL_TAKEN' });
    }
    const hash = await hashPassword(parsed.data.password);
    const info = db
      .prepare('INSERT INTO users (email, password_hash, display_name) VALUES (?, ?, ?)')
      .run(email, hash, parsed.data.displayName);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ token: signToken({ userId: user.id }), user: safeUser(user) });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'Email already registered', code: 'EMAIL_TAKEN' });
    }
    next(err);
  }
});

// POST /login
router.post('/login', async (req, res, next) => {
  const parsed = loginInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });
  try {
    const email = parsed.data.email.toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !(await verifyPassword(parsed.data.password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    res.json({ token: signToken({ userId: user.id }), user: safeUser(user) });
  } catch (err) {
    next(err);
  }
});

// GET /me  (protected)
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: safeUser(req.user) });
});

export default router;
