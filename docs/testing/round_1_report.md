# Round 1 Report — Auth (Phase 1)

**Date:** 2026-07-18
**Target host:** http://localhost:5174 (local backend, Phase 1)
**Status:** ✅ PASSING
**Executed:** 12 · **Passed:** 12 · **Failed:** 0

> Run against the Phase 1 server (`server/index.js` + `routes/auth.js`, `core/auth.js`, `middleware/auth.js`, `db.js`). Each endpoint hit three ways per the testing plan: valid, bad input, unauthorized. A fresh timestamped email was used so the run is repeatable.

## Issues Discovered

None. All auth behaviour matches `09-api-testing-plan.md` Round 1 and the requirement/controller specs.

Note (environment, not a code issue): SQLite **WAL mode** (`db.js` → `PRAGMA journal_mode = WAL`) throws `disk I/O error` on a network/9p-mounted filesystem, so the test was run from a local copy of `server/` with a fresh `data/` dir. This affects only sandboxed test runs on a mounted drive; on a normal local disk (dev laptop, deploy host) WAL works fine. No change needed for v1.

## Test Cases

| # | Method | Endpoint | Case | Expected | Actual | Pass | Notes |
|---|---|---|---|---|---|---|---|
| 1 | GET | /api/v1/health | server up | 200 | 200 | ✅ | `{"ok":true}` |
| 2 | POST | /api/v1/auth/register | valid | 201 | 201 | ✅ | returns `{token,user}`, **no password_hash** in body |
| 3 | POST | /api/v1/auth/register | duplicate email | 409 | 409 | ✅ | `code:"EMAIL_TAKEN"` |
| 4 | POST | /api/v1/auth/register | bad email | 400 | 400 | ✅ | zod: `email:["Invalid email"]` |
| 5 | POST | /api/v1/auth/register | password < 8 | 400 | 400 | ✅ | zod: min 8 chars |
| 6 | POST | /api/v1/auth/login | valid | 200 | 200 | ✅ | returns `{token,user}` |
| 7 | POST | /api/v1/auth/login | wrong password | 401 | 401 | ✅ | generic `Invalid email or password` |
| 8 | POST | /api/v1/auth/login | unknown email | 401 | 401 | ✅ | same generic message (no user enumeration) |
| 9 | POST | /api/v1/auth/login | missing password | 400 | 400 | ✅ | `Invalid input` |
| 10 | GET | /api/v1/auth/me | valid token | 200 | 200 | ✅ | returns `{user}` |
| 11 | GET | /api/v1/auth/me | no token | 401 | 401 | ✅ | `code:"NO_TOKEN"` |
| 12 | GET | /api/v1/auth/me | garbage token | 401 | 401 | ✅ | `code:"BAD_TOKEN"` |

## Observations (good behaviour confirmed)

- **No password hash leaks** — `safeUser()` strips `password_hash`; register/login/me all return only `id, email, displayName, createdAt`.
- **No user enumeration** — wrong password (7) and unknown email (8) return the *same* 401 message, so an attacker can't tell which emails exist.
- **Email normalised** — stored lowercased, so duplicate detection and login are case-insensitive on the email.
- **JWT payload** — decodes to `{ userId, iat, exp }`; 7-day expiry as configured.
- **Error `code`s present** — `EMAIL_TAKEN`, `NO_TOKEN`, `BAD_TOKEN` for the frontend to branch on.

## Suggested Fixes

None required for Round 1. (Future, per plan Round 5 — not Phase 1: rate-limiting on `/auth/login` and `/auth/register` before any public launch.)

## Definition of Done

Round 1 report shows **all 12 cases passing** → Phase 1 exit check met. Cleared to begin **Phase 2 — Tracks & Enrollment**.
