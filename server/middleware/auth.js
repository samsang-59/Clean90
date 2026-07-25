// requireAuth — Phase 1. Verifies the Bearer JWT, loads the user, sets req.user.
import { verifyToken } from '../core/auth.js';
import db from '../db.js';

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required', code: 'NO_TOKEN' });
  }
  try {
    const { userId } = verifyToken(token);
    const user = db
      .prepare('SELECT id, email, display_name, created_at FROM users WHERE id = ?')
      .get(userId);
    if (!user) return res.status(401).json({ error: 'Invalid token', code: 'BAD_TOKEN' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token', code: 'BAD_TOKEN' });
  }
}
