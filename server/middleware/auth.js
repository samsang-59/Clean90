// requireAuth — the JWT guard in front of every protected route (Doc 04).
//
// It proves only that the caller is logged in (authentication). It does NOT
// prove they own a given row (authorization) — Doc 06 pattern 3 handles that by
// deriving every lookup from req.userId, so there is no id for a caller to abuse.
import { verifyToken } from '../core/auth.js';

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';

  // Expected form: "Bearer <token>"
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'authentication required', code: 'NO_TOKEN' });
  }

  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'invalid or expired token', code: 'BAD_TOKEN' });
  }

  // Everything downstream reads identity from here — never from the request body.
  req.userId = payload.user_id;
  next();
}
