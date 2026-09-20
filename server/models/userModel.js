// Model — the `users` table definition. [P1]
import { ensureTable } from './tableUtils.js';

// email is UNIQUE **COLLATE NOCASE**: the app still lowercases before every
// insert/lookup (services/authService.js), but the database no longer depends
// on it — 'A@b.com' and 'a@b.com' can never become two accounts, so the 14-day
// elimination cooldown can't be dodged by changing case (findings §3).
const CREATE_USERS = `
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    display_name  TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );
`;

export function createUsersTable(db) {
  ensureTable(db, { name: 'users', createSql: CREATE_USERS, marker: 'COLLATE NOCASE' });
}
