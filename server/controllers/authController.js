// Controller — bridges HTTP req/res to the auth service. No SQL, no business
// rules here; just: take req.validated / req.user, call the service, shape
// the response.
import * as authService from '../services/authService.js';

// Shape a DB row into the safe API user (camelCase, never the password hash).
function safeUser(u) {
  return { id: u.id, email: u.email, displayName: u.display_name, createdAt: u.created_at };
}

export async function register(req, res, next) {
  try {
    const { token, user } = await authService.registerUser(req.validated);
    res.status(201).json({ token, user: safeUser(user) });
  } catch (err) {
    if (err instanceof authService.EmailTakenError) {
      return res.status(409).json({ error: err.message, code: 'EMAIL_TAKEN' });
    }
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const result = await authService.loginUser(req.validated);
    if (!result) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    res.json({ token: result.token, user: safeUser(result.user) });
  } catch (err) {
    next(err);
  }
}

export function me(req, res) {
  res.json({ user: safeUser(req.user) });
}
