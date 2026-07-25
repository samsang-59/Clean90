# Execution Camp — 06 Phase-Wise Build Plan

> The ordered build. Finish each phase (its **exit check** must pass) before the next. **Backend is fully built and API-tested before the frontend starts.** Inside each backend phase, follow **table (in `db.js`) → schema (zod) → route handler (which holds the controller logic) → service/helper**. There are **no formal migrations** — tables are created in `db.js` (see `01 §1`). Doc refs: `02-models`, `03-controllers`, `04-routes`, `05-schemas`.

---

## Phase 1 — Scaffold, DB, Auth
**Goal:** a running server with accounts.

**Build:**
- Root `package.json` (concurrently dev), `server/` + `web/` packages, `.env.example`.
- `server/index.js`: express, cors, `express.json`, `GET /api/v1/health`, mount `/api/v1/auth`, central error handler, `app.listen(API_PORT)`. (All routes are under `/api/v1`; later phases add their router mounts + the scheduler here.)
- `core/config.js` (env), `core/auth.js` (hash/verify pw, sign/verify JWT), `core/time.js` (`todayTZ`, `addDays` — built here as part of `core/`; first *used* in Phase 2 for `start_date`/cooldown).
- `db.js`: open SQLite, WAL + `foreign_keys=ON`, create **users** table + `UNIQUE(email)`.
- `middleware/auth.js` (`requireAuth`), `middleware/error.js`.
- `routes/auth.js`: `register`, `login`, `me` (+ `05-schemas` registerInput/loginInput).

**Exit check:** `curl /api/v1/health` → `{ok:true}`; register returns a token; login returns a token; `me` works with the token and 401s without it. → **API Testing Round 1 (Auth)** green.

## Phase 2 — Tracks & Enrollment
**Goal:** a user can start a run.

**Build:**
- `db.js`: **enrollments** + **checkins** tables + indexes (incl. **partial unique** `WHERE status='active'`).
- `engine/phases.js`: `phaseForDay`, `graceFor`, `phaseDayRange`, `tasksForTrack`, `TASKS`.
- `routes/tracks.js`: `listTracks`.
- `routes/enrollments.js`: `enroll` (validate track + routineMode + restDays; reject active/cooldown) and `getMyEnrollment` (derived state).

**Exit check:** **API Testing Round 2 (Tracks + Enrollment)** — list tracks; enroll in each track type incl. ALL (with routineMode/restDays validation); second enroll blocked (409); `getMyEnrollment` returns correct derived phase/day/grace.

## Phase 3 — Check-ins, Rollover engine, Scheduler
**Goal:** the daily loop and the state machine.

**Build:**
- `core/time.js`: finish `dayNumber`, `isRestDay`, `dayIsCompliant`.
- `routes/checkins.js`: `submitCheckin` (upsert, per-task grace, **synchronous elimination**), `getCheckins`.
- `services/rollover.js`: `runRollover` + `processEnrollment` (auto-off, rest-day handling, per-task elimination, phase advance, completion, idempotency).
- `workers/scheduler.js`: node-cron daily job → `runRollover`; start it in `index.js`.
- **Unit tests:** `engine/phases.js` (phase/grace math) and `rollover` (feed fixed dates: normal day, cheat-to-elimination, rest day, catch-up).

**Exit check:** unit tests green; **API Testing Round 3 (Check-ins + Rollover)** — submit done/off; 6th cheat eliminates; rest day costs no grace; calling `runRollover` for a date advances/eliminates correctly and is idempotent on re-run.

## Phase 4 — Scoring & Leaderboard
**Goal:** the competitive board.

**Build:**
- `services/scoring.js`: `compliantDays`, `complianceRate`, `standingForRun`.
- `routes/leaderboard.js`: `getLeaderboard` (per track; compute standings; eliminated frozen; sort; paginate).

**Exit check:** **API Testing Round 4 (Leaderboard)** — four separate boards; ranking order matches standing math; eliminated runs appear frozen; pagination works.

> ✅ **Backend complete and fully API-tested. Only now does the frontend begin.**

### Interlude — finalize frontend planning
Before writing any UI, revisit and **lock `08-frontend-pages.md`** now that the API is actually built and tested. Building the backend often refines the UI plan (real response shapes, edge cases), so the page designs are finalized here, not earlier. Then start Phase 5.

## Phase 5 — Frontend (React), page by page
**Goal:** the UI, wired to the tested API.

**Build (in order):**
1. Tooling/theme: `vite.config.js` (proxy), `tailwind.config.js`, `index.css`, `main.jsx`.
2. `lib/api.js` (configurable base URL), `lib/constants.js`, `lib/utils.js`, `context/AuthContext.jsx`.
3. UI primitives: `ui/Button`, `ui/Field`, `ui/Card`.
4. Routing + guards: `App.jsx` (protected routes via AuthContext).
5. Pages: `Login` + `Register` → `Enroll` (track + routineMode + rest-day picker) → `Dashboard` (`PhaseProgress`, `CheckInWidget`) → `Leaderboard`.
6. Polish: toasts, loading states, empty/cooldown states.

**Exit check:** click through the real flows end to end — register → enroll → check in → see it on the dashboard → see yourself on the leaderboard; simulate elimination + cooldown UI.

## Phase 6 — Deploy & Mobile (OPTIONAL, post-web / post-placement)
Per `01 §5`. Not part of the core v1 build, but v1 is shaped so this phase is *additive*, not a rewrite:
- **Host the backend** publicly; move SQLite → a persistent-disk host or **Postgres + migrations**; enable backups.
- **Lock down CORS** to the app's real origin(s) — dev uses open `cors()`; production must allow-list the web origin and the Capacitor origin (`capacitor://localhost` / `https://localhost`).
- **Production config** in `core/config.js`: DB URL, `JWT_SECRET`, allowed origins, hosted API URL.
- **Wrap with Capacitor** for the Play Store: build the frontend, point `VITE_API_BASE` at the hosted API, use **hash (or configured history) routing** so deep links work inside the webview, and store the JWT in **native secure storage** (not plain localStorage).
- **Bring deferred essentials into scope:** password reset + email, refresh tokens (real users forget passwords; published apps shouldn't force frequent re-logins).

---

## Designed for scale & a future mobile app
v1 is deliberately shaped so scaling and the Play Store launch are **additive, not a rewrite**.

**Already in place (no rework later):**
- **Stateless JWT in the `Authorization` header** (not cookies) — works cleanly inside a Capacitor/native webview; cookie auth is painful there. *(A mobile-friendly choice we made on purpose.)*
- **Configurable API base URL** (`VITE_API_BASE`) — the same frontend points at localhost (dev) or the hosted API (prod/mobile) with zero code change.
- **Layered backend** (routes → services → engine, single `db.js`) — new features (contest, cohorts) slot in as new modules; DB access is isolated for a future Postgres swap.
- **Engine generalizes to a task-set** (`tasksForTrack`) — combos, new tracks, and durations become additive config, not new logic.
- **Reserved `proof_url` column** — proof upload attaches later with no schema break.
- **Indexes on the hot paths** (leaderboard `track,status`; history) already defined.
- **Documented upgrade paths** for every known limit: leaderboard compute-on-read → cache; single-cron rollover → job queue; SQLite → Postgres + migrations; single TZ → per-user TZ.

**API versioning — ✅ APPLIED.** All routes are prefixed `/api/v1/…`. Once a mobile app is published you can't force everyone to update, so old installs keep calling old endpoints; the version prefix lets you ship `/api/v2` later **without breaking published apps** (exactly what CleanPlates did). The Vite dev proxy still matches on `/api`, and the frontend's `VITE_API_BASE` + `/api/v1` prefix means the same client works in dev and mobile.

## Testing discipline (applies every phase)
Each backend phase ends with its **API testing round** (detailed in the testing-plan doc): every endpoint hit three ways — **valid**, **bad input**, **unauthorized/forbidden/not-found** — expected vs actual status, then a `round_N_report.md`. Re-run after any fix until green. The rollover and phase math also get **unit tests** (they're pure and bug-prone).

---

*Planning pack is complete. **Next action: build Phase 1**, testing each phase against `09-api-testing-plan.md`. Finalize `08-frontend-pages.md` after Phase 4 (backend tested), before Phase 5.*
