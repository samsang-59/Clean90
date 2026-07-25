# Execution Camp — 01 Architecture Decisions (LOCKED)

> Second planning doc. Every major technical choice is finalized here **with a reason**, so the coding phase never re-litigates architecture. If a decision changes later, it changes *here first*, then in code. (Same discipline as CleanPlates' "Key Architectural Decisions" table.)
>
> Depends on: `00-requirement-analysis.md` (locked). Feeds: `02-models.md`, `03-controllers.md`, `04-routes.md`, `05-schemas.md`.

---

## 1. The locked stack

| Area | Decision | Reason |
|---|---|---|
| **Backend runtime** | Node.js, ES modules (`"type":"module"`) | Same language as the frontend; one mental model; you already know it from JobPilot. |
| **Web framework** | Express | Minimal, ubiquitous, easy to explain in an interview. |
| **API versioning** | All routes under `/api/v1/…` | A published mobile app can't be force-updated; the prefix lets us ship `/api/v2` later without breaking old installs. Cheap now, essential later. |
| **Database** | SQLite | Single user-base, single file, zero-config, trivial to back up/reset. Right size for v1. |
| **DB driver** | Node built-in `node:sqlite` (`DatabaseSync`) | No native build step (painless on Windows), synchronous API keeps query code simple. |
| **DB safety** | WAL mode + `PRAGMA foreign_keys = ON` at startup | WAL = smoother reads/writes; FK on = cascade deletes actually enforced (SQLite defaults them off). |
| **Migrations** | None formal in v1 — `CREATE TABLE IF NOT EXISTS` in `db.js` | App is small; a full migration tool is overkill. (Note the trade-off: schema changes mean editing `db.js` / recreating the file. Alembic-style migrations = future.) |
| **Auth** | JWT (access token only), `jsonwebtoken` | Stateless, simple, standard. Access-only (no refresh token) keeps v1 lean. |
| **Password hashing** | `bcryptjs` (pure JS) | No native build; safe default hashing. |
| **Validation** | `zod`, one schema per endpoint | Runtime-safe inputs at the boundary; same pattern you already understand. |
| **Scheduled jobs** | `node-cron`, one daily rollover job | The 90-day engine needs a daily tick; node-cron is the lightest option (no Redis/queue). |
| **Time / day boundary** | Single server timezone (Asia/Kolkata) | Locked in `00 §7`; one cron, one definition of "today." |
| **Frontend** | React + Vite | Fast dev, component model, matches your experience. |
| **Routing** | `react-router-dom` | Multiple real pages (login, dashboard, leaderboard) — needs client routing (JobPilot didn't). |
| **Styling** | Tailwind CSS | Utility-first, quick, consistent. |
| **Frontend state** | Plain React state + one `AuthContext` | App is small; Redux would be overkill. Auth (token/user) is the only truly global state. |
| **Dev wiring** | Vite proxy `/api` → backend | Browser makes same-origin calls; no CORS pain in dev. (Prod/mobile: **CORS must be locked to real origins** incl. the Capacitor origin — see Phase 6.) |
| **Secrets** | Only in backend `.env` (`JWT_SECRET`, etc.) | Never shipped to the browser. |
| **External calls** | None in v1 | No scraping/AI/email — everything is local. (Email reminders = future scope.) |

## 2. Cross-cutting rules (decide once, apply everywhere)

These are the conventions every file follows. Fixing them here is what keeps the codebase uniform.

1. **Validate at the boundary.** Every route handler validates its input with a `zod` schema (from `05-schemas.md`) *before* any logic. Invalid input → `400` with details.
2. **Uniform error contract.** Throw `Error` objects carrying `.status` and `.code`; a single central error middleware serializes them to `{ error, code }`. The frontend's API client re-throws with `.code` so components can branch (e.g. show a specific message). *(Same pattern proven in JobPilot.)*
3. **Auth via a `requireAuth` dependency.** Protected routes read the `Authorization: Bearer <jwt>`, verify it, load the user, and set `req.user`; missing/invalid → `401`. Public routes: `register`, `login`, and the health check only.
4. **Ownership checks.** A user may only read/mutate **their own** enrollment and check-ins. Every enrollment/check-in handler verifies `resource.user_id === req.user.id` → else `403/404`. (The one exception is the leaderboard, which is public-within-app and read-only.)
5. **Derived values are never set by clients.** `current_phase`, `current_day`, grace used, `status`, and every leaderboard **standing** are computed by the engine/services from check-in data — never accepted from the request body. Routes accept intents (`check in`, `enroll`, `restart`), not state.
6. **Time is server-authoritative.** "Today," day boundaries, and cooldown math all use the server timezone (Asia/Kolkata). Clients never send dates that drive elimination.
7. **The daily rollover is idempotent.** Running it twice for the same date must not double-count. It records what date each enrollment was last rolled to and skips already-processed days (so a restart or an overlapping run is safe).
8. **Passwords never leave the server** and are never returned in any response body (no `password_hash` in a `UserSchema`).

## 3. Auth model (v1 specifics)

- **Register:** email + password + display name → hash password → create user → return a JWT + safe user profile.
- **Login:** verify password → return JWT + profile.
- **Token:** signed with `JWT_SECRET`, `JWT_EXPIRES_IN` (default `7d`), payload = `{ userId }`. Stored client-side in `localStorage`, attached as `Authorization: Bearer` on every request by the API client.
- **No refresh tokens, no email verification, no password reset in v1** — all future scope. (When the token expires, the user logs in again.)
- **`GET /auth/me`** returns the current user from the token — used by the frontend to restore the session on reload.

## 4. The scheduler (why and how)

The 90-day engine is time-driven: every day, each active run must advance, auto-mark missing check-ins as `off`, and check for elimination/completion. That work is centralized in **one `node-cron` job** (`workers/scheduler.js`) that runs once daily (`ROLLOVER_CRON`, default 00:05 Asia/Kolkata) and calls `services/rollover.js`.

- The rollover logic is a **plain function** callable independently — so it's **unit-testable** without waiting for a real day to pass (Phase 3 tests call it directly with a fixed date).
- It is **idempotent** (rule §2.7): safe to re-run.
- Heavier options (Redis + a queue like CleanPlates' ARQ) are unnecessary at this scale — noted as future scope if the job grows.

## 5. Path to mobile / Play Store (optional, post-web)

v1 ships as a **web app**. A native/Play Store release is an **optional follow-on** if time allows after the web app is deployed (and realistically post-placement). Chosen route: **Capacitor** — it wraps the existing React build into an installable Android app with no rewrite.

**Rough effort (first-timer, web app already built):** ~4–7 focused days end-to-end — deploy backend publicly (~1–2d), add Capacitor + test on device (~1–2d), mobile polish/icon/splash (~1d), Play Store account + privacy policy + listing + submit (~1d) + Google review wait. ~3–4 days if the backend is already deployed.

**Going to the store also pulls these back into scope** (currently deferred): public hosting, a persistent/hosted DB (likely Postgres) + migrations, and password reset + email (real users forget passwords).

**Two cheap "wrap-ready" measures we bake in now** so mobile is painless later:
1. **Configurable API base URL** — the frontend API client reads a base URL: relative `/api` in dev (Vite proxy), an absolute hosted URL in production/mobile (there's no proxy inside a packaged app).
2. **Responsive, mobile-friendly UI** — design pages to work at phone widths from the start.

## 6. Deliberately deferred (so choices are explicit, not forgotten)

- Refresh tokens / password reset / email verification.
- Formal DB migrations (Alembic-style).
- Redis / job queue for background work (needed if the daily rollover grows beyond a single cron — see `03 §6`).
- **Rate limiting** — **required before a public/mobile launch**, especially on `/auth/login` and `/auth/register` (brute-force + account-spam protection). Structured logging + monitoring come with it.
- Postgres (only needed for real multi-user scale; the partial-unique index and TEXT dates we use port cleanly to it).
- Deployment/hardening (Docker, reverse proxy) — its own final phase if we ship publicly, mirroring CleanPlates Phase 10.

*(These are "known and scheduled," not blind spots — each is called out in the phase that introduces it.)*

---

*Next doc: `02-models.md` — every table (users, enrollments, checkins), column by column, with the `task`/per-task-grace and standing-scoring needs from doc 00 baked in. We lock this before writing any route.*
