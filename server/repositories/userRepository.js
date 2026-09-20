// Repository — the only place `users` SQL is written. [P1]
import db from '../db.js';

const findByEmailStmt = db.prepare('SELECT * FROM users WHERE email = ?');
const findByIdStmt = db.prepare('SELECT * FROM users WHERE id = ?');
// Deliberately excludes password_hash — used for anything that ends up on req.user.
const findSafeByIdStmt = db.prepare(
  'SELECT id, email, display_name, created_at FROM users WHERE id = ?'
);
const insertUserStmt = db.prepare(
  'INSERT INTO users (email, password_hash, display_name) VALUES (?, ?, ?)'
);

export function findByEmail(email) {
  return findByEmailStmt.get(email);
}
export function findById(id) {
  return findByIdStmt.get(id);
}
export function findSafeById(id) {
  return findSafeByIdStmt.get(id);
}
export function insertUser(email, passwordHash, displayName) {
  return insertUserStmt.run(email, passwordHash, displayName);
}
