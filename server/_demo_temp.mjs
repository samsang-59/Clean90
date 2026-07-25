// Uses the PROJECT'S OWN auth helpers + a throwaway in-memory copy of the users table.
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { hashPassword, verifyPassword, signToken, verifyToken } from './core/auth.js';

const line = (t) => console.log('\n──────── ' + t + ' ────────');
const show = (label, v) => console.log('   ' + label + ':', v);

// same table as db.js
const db = new DatabaseSync(':memory:');
db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL, display_name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));`);

// same zod schemas as routes/auth.js
const registerInput = z.object({ email: z.string().email().max(200), password: z.string().min(8).max(200), displayName: z.string().trim().min(1).max(60) });
const loginInput = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) });
const safeUser = (u) => ({ id: u.id, email: u.email, displayName: u.display_name, createdAt: u.created_at });

// ═══════════════ SCENARIO 1: Riya registers (brand new) ═══════════════
line('SCENARIO 1 — Riya registers for the first time');
const body1 = { email: 'Riya@Gmail.com', password: 'sunflower22', displayName: 'Riya' };
show('what Riya sends (req.body)', JSON.stringify(body1));

const parsed1 = registerInput.safeParse(body1);
show('zod validation passed?', parsed1.success);

const email1 = parsed1.data.email.toLowerCase();
show('email lowercased & stored as', email1);

const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email1);
show('duplicate check found', existing ?? 'nothing (she is new)');

const hash = await hashPassword(parsed1.data.password);
show('password "sunflower22" becomes hash', hash);

const info = db.prepare('INSERT INTO users (email, password_hash, display_name) VALUES (?,?,?)').run(email1, hash, parsed1.data.displayName);
const user1 = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
show('row saved in DB', JSON.stringify(user1));

const token1 = signToken({ userId: user1.id });
show('JWT token issued', token1);
console.log('   >>> RESPONSE 201:', JSON.stringify({ token: token1.slice(0,25)+'...', user: safeUser(user1) }));

console.log('\n   (decode the token to see what is inside it:)');
show('token payload', JSON.stringify(verifyToken(token1)));

// ═══════════════ SCENARIO 2: same email again ═══════════════
line('SCENARIO 2 — Riya registers AGAIN with the same email');
const body2 = { email: 'riya@gmail.com', password: 'anotherpass9', displayName: 'Riya' };
show('what she sends', JSON.stringify(body2));
const email2 = body2.email.toLowerCase();
const dup = db.prepare('SELECT id FROM users WHERE email = ?').get(email2);
show('duplicate check found', JSON.stringify(dup) + '  <-- she already exists');
console.log('   >>> RESPONSE 409:', JSON.stringify({ error: 'Email already registered', code: 'EMAIL_TAKEN' }));
console.log('   (password never hashed, nothing inserted — handler stops here)');

// ═══════════════ SCENARIO 3: wrong password ═══════════════
line('SCENARIO 3 — Riya logs in with the WRONG password');
const body3 = { email: 'riya@gmail.com', password: 'sunflower99' };  // real one was ...22
show('what she sends', JSON.stringify(body3));
const p3 = loginInput.safeParse(body3);
show('zod validation passed?', p3.success);
const found = db.prepare('SELECT * FROM users WHERE email = ?').get(body3.email.toLowerCase());
show('user found in DB?', found ? 'yes, id ' + found.id : 'no');
const ok = await verifyPassword(body3.password, found.password_hash);
show('bcrypt.compare("sunflower99", storedHash)', ok + '  <-- does not match');
console.log('   >>> RESPONSE 401:', JSON.stringify({ error: 'Invalid email or password' }));

// bonus: correct login for contrast
line('For contrast — same login with the CORRECT password');
const ok2 = await verifyPassword('sunflower22', found.password_hash);
show('bcrypt.compare("sunflower22", storedHash)', ok2 + '  <-- matches!');
const token3 = signToken({ userId: found.id });
console.log('   >>> RESPONSE 200: new token issued', token3.slice(0,25)+'...');
