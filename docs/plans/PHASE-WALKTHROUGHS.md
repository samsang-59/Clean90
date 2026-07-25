# Execution Camp — Phase Walkthroughs (concrete)

> Companion to `06-phase-wise-plan.md`. Where that doc lists what each phase contains, this walks each phase **concretely** — the order you actually build in, what each step gives you, and *what it looks like when it works* (real commands + expected output). Read this to feel the build before starting it, and to decide if the plan needs another pass.
>
> Golden rule that repeats every phase: **build inside-out (table → validation → route/logic → service), then prove it with the phase's test round before moving on.**

---

## How to read the `curl` checks (read once)

Each phase's "what it looks like when it works" uses **`curl`** — a tool that sends an HTTP request from the terminal (the same request a browser makes, but manual and visible). We use it because the backend is built and tested *before* any frontend exists, so `curl` is **you acting as the frontend by hand**.

Reading the syntax:
- `curl` — make a request. `-X POST` sets the method (**POST** = create; **GET** is the default = fetch).
- `localhost:5174/…` — the **address**: your computer (`localhost`), your backend's port (`5174`), the endpoint path.
- `-H '…'` — a **header**. Two you'll see: `Content-Type: application/json` ("my body is JSON") and `Authorization: Bearer eyJ…` (your login **token** — required on protected routes; `eyJ…` is the real token, abbreviated).
- `-d '{…}'` — the **body** (the JSON you're sending).
- A `\` at a line's end means "the command continues"; lines starting with `#` are **comments** (the expected result, not something you type); `→` means "the server responds with".
- **Status codes:** `200` ok · `201` created · `400` bad input · `401` not logged in · `403` forbidden · `404` not found · `409` conflict.

The rhythm you'll see each phase: **one happy-path call, one negative call (something that should be rejected), one read-back call.** That trio is how each test round is built.

---

## Phase 1 — Scaffold, DB, Auth
**You're building:** a server that runs and can create/log-in accounts. Nothing else in the app can exist until there's a running server and a notion of "a user."

**The order you build it in (and why):**
1. **Root `package.json` + installs.** So `npm run dev` starts both server and web. You do this first because you can't run anything otherwise.
2. **`server/index.js` — a bare Express app with `/api/v1/health`.** Build the *smallest thing that runs* and confirm it before adding complexity.
   - *What it looks like:* `npm run dev`, then `curl localhost:5174/api/v1/health` → `{"ok":true}`. If that works, your server, port, and JSON middleware are all correct. First win.
3. **`db.js` — open SQLite (WAL + FK on), create the `users` table.** Now the server has memory.
4. **`core/config.js` + `core/auth.js`.** Config reads env; auth gives you `hashPassword`, `verifyPassword`, `signToken`, `verifyToken` — the four primitives register/login need.
5. **`middleware/auth.js` (`requireAuth`) + `middleware/error.js`.** The gate for protected routes and the one place errors become JSON.
6. **`routes/auth.js` — `register`, `login`, `me`.** Compose the primitives into the three endpoints.

**What it looks like when it works (the exit check, concretely):**
```
# register
curl -X POST localhost:5174/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"riya@x.com","password":"secret123","displayName":"Riya"}'
# → 201 { "token":"eyJ...", "user":{...} }   (no password_hash!)

# use the token
curl localhost:5174/api/v1/auth/me -H "Authorization: Bearer eyJ..."
# → 200 { "user":{...} }

curl localhost:5174/api/v1/auth/me
# → 401   (no token)
```
**What each call does:** (1) **register** — POST your signup details, get back `201` with a `token` (your "logged-in badge") and your user. (2) **me with token** — attach the badge; the server recognizes you → `200` + profile (proves login works). (3) **me without token** — no badge → `401` (proves the gate blocks strangers; a login that lets everyone in is broken). The story: *create a badge → show it, get in → show up with no badge, get turned away.*

Then run **Round 1** (all 12 auth cases) → green.

**Why this is Phase 1:** every other feature is scoped to a user, so accounts + the auth gate are the foundation everything stands on.

---

## Phase 2 — Tracks & Enrollment
**You're building:** the ability to *start a challenge*. After this phase a logged-in user can enroll and see "I'm on Phase 1, Day 1."

**The order:**
1. **`db.js` — add `enrollments` + `checkins` tables + indexes** (including the partial-unique `WHERE status='active'` that makes "one active run" a DB guarantee). Data model before logic.
2. **`engine/phases.js` — the pure functions** (`phaseForDay`, `graceFor`, `phaseDayRange`, `tasksForTrack`). Build these first because enrollment's derived state (phase, grace) needs them, and they're trivially unit-testable.
3. **`routes/tracks.js` — `listTracks`.** Static config the enroll screen reads. Easiest route; good warm-up.
4. **`routes/enrollments.js` — `enroll` + `getMyEnrollment`.** The real logic: validate track + routineMode + restDays, reject an active run / cooldown, insert, and return derived state.

**What it looks like when it works:**
```
curl -X POST localhost:5174/api/v1/enrollments \
  -H "Authorization: Bearer eyJ..." -H 'Content-Type: application/json' \
  -d '{"track":"no_sugar"}'
# → 201 { "track":"no_sugar","currentDay":1,"currentPhase":1,
#         "grace":{"no_sugar":{"used":0,"budget":5,"left":5}}, ... }

# enroll again while active
# → 409 { "error":"...","code":"ACTIVE_EXISTS" }

curl localhost:5174/api/v1/enrollments/me -H "Authorization: Bearer eyJ..."
# → 200 { current phase/day/grace/streak/standing }
```
**What each call does:** (1) **enroll** — POST `{track}` (now *with* your token, since enrollment is protected) → `201` with `currentDay:1`, `currentPhase:1`, and `grace {used:0, budget:5, left:5}` (Phase 1 allows 5 cheat days, none used yet). (2) **enroll again** — the same call while already active → `409 ACTIVE_EXISTS` (proves the "one active run" rule, enforced by both the code check and the DB's partial-unique index). (3) **/enrollments/me** — a GET to read your run back → `200` with the exact state the dashboard will later render.

Then run **Round 2** → green.

**Why after Phase 1:** an enrollment belongs to a user, so you need auth first. **Why before Phase 3:** you can't check in to a run that doesn't exist yet.

---

## Phase 3 — Check-ins, Rollover engine, Scheduler
**You're building:** the beating heart — the daily loop and the state machine that advances runs, auto-marks missed days, and eliminates. This is the phase to slow down on; it's the hardest and the most interview-worthy.

**The order:**
1. **Finish `core/time.js`** (`dayNumber`, `isRestDay`, `dayIsCompliant`) — everything below needs correct day math.
2. **`routes/checkins.js` — `submitCheckin` + `getCheckins`.** Submitting a check-in recomputes grace and can eliminate *synchronously* (logging an over-budget cheat).
3. **`services/rollover.js` — `runRollover` + `processEnrollment`.** The nightly state machine: fill missing days as auto-`off` (or `rest`), check per-task grace, eliminate/advance/complete, idempotently.
4. **`workers/scheduler.js`** — wire `runRollover` to a daily `node-cron`; start it in `index.js`.
5. **Unit tests** for `phases.js` and `rollover` (feed fixed dates — this is where you catch the subtle bugs).

**What it looks like when it works:**
```
# a normal check-in
curl -X POST localhost:5174/api/v1/checkins -H "Authorization: Bearer eyJ..." \
  -d '{"task":"no_sugar","status":"done"}'
# → 200 { checkin, enrollment: { currentStreak:+1, grace... } }

# log cheats until over budget (Phase 1 = 5)
# the 6th → 200 { enrollment: { "eliminated":true, "cooldownUntil":"..." } }
```
**What each call does:** (1) **check-in** — POST `{task, status:"done"}` → `200`; the response bundles your updated enrollment (streak +1, grace recomputed) so the UI refreshes in one round-trip. (2) **the 6th cheat** — keep POSTing `status:"off"` in Phase 1 (budget 5); the 6th pushes you over → still `200`, but the enrollment comes back `eliminated:true` with a `cooldownUntil` date (elimination fires *synchronously* on that check-in).

And in a **unit test** (not HTTP — because "a day passed" can't be tested over the network), call `runRollover('2026-07-06')` on a run that missed yesterday → assert yesterday became `off`, the day advanced, and calling it *again* changes nothing (idempotent). Then **Round 3** → green.

**Why after Phase 2:** the engine operates on enrollments + the phase functions from Phase 2. **Why it gets unit tests:** the rollover is pure logic with many branches (miss, rest, eliminate, catch-up) — exactly what unit tests are for, and you can't easily test "a day passed" over HTTP.

---

## Phase 4 — Scoring & Leaderboard
**You're building:** the competitive layer — turning check-in data into a ranked board.

**The order:**
1. **`services/scoring.js`** (`compliantDays`, `complianceRate`, `standingForRun`) — pure functions over a run's check-ins.
2. **`routes/leaderboard.js` — `getLeaderboard`** — for a track, compute each run's standing, sort, paginate; eliminated runs appear frozen.

**What it looks like when it works:**
```
curl "localhost:5174/api/v1/leaderboard?track=no_sugar" -H "Authorization: Bearer eyJ..."
# → 200 [ {rank:1, displayName:"...", standing:184.5, ...},
#         {rank:2, ..., status:"eliminated", frozen:true},
#         {rank:3, "Riya", standing:100.0, ...} ]
```
**What each call does:** a single **GET** to `/leaderboard?track=no_sugar` (the `?track=…` is a **query parameter** — a filter passed in the URL) → `200` with an array of ranked rows, sorted by standing, the eliminated run marked `frozen:true`. This endpoint is read-only and cross-user, so there's no "ownership" negative case — the negative test is just a bad track (`?track=xyz` → `400`). Verify the order matches the standing math and that `?track=all` returns a *separate* board (four boards total).

Then **Round 4** → green.

**Why last in the backend:** standing is derived from check-in data, which only exists once Phase 3 works. After this, **the backend is complete and fully API-tested.**

---

## Interlude — finalize frontend planning
Now that the API is real and tested, revisit and **lock `08-frontend-pages.md`**. Building the backend usually reveals small refinements (exact response shapes, an extra empty/cooldown state) — fold those in before writing any UI.

---

## Phase 5 — Frontend (React), page by page
**You're building:** the UI, wired to the already-tested API. Because the backend is proven, every bug you hit here is a *frontend* bug — you're never debugging two layers at once.

**The order (bottom-up):**
1. **Tooling/theme** (`vite.config`, `tailwind.config`, `index.css`, `main.jsx`) — the canvas.
2. **`lib/api.js` + `AuthContext` + `constants`/`utils`** — the plumbing every page uses.
3. **UI primitives** (`Button`, `Field`, `Card`) — the Lego bricks.
4. **Routing + guards** (`App.jsx`, `ProtectedRoute`).
5. **Pages, in user-journey order:** Login/Register → Enroll → Dashboard → Leaderboard.
6. **Polish:** toasts, loading skeletons, empty/cooldown/eliminated states.

**What it looks like when it works (exit check):** in the browser — register → enroll in No Sugar → check in "done" → watch the dashboard's streak/grace update → open the leaderboard and see yourself; then force an elimination and confirm the cooldown screen shows the return date.

**Why last:** the frontend consumes the API; building it against a *proven* backend is the entire reason we tested in rounds first.

---

## Phase 6 — Deploy & Mobile (OPTIONAL, post-placement)
**You're building:** a public, installable app. Additive, not a rewrite (that's the point of the whole design).

**The order:** host the backend (SQLite→Postgres + migrations, backups) → lock CORS to real origins → production `config.js` → wrap with Capacitor (point `VITE_API_BASE` at the host, hash routing, native secure token storage) → bring in password reset + refresh tokens → run the future **Round 5 (Security & Load)**.

**Why optional/last:** none of it is needed to validate the idea or for the portfolio; it's the launch step, best done once the product is proven and (realistically) after placements.

---

## The shape of every phase (the pattern to notice)
1. **Data/pure-functions first** (table, engine) — the things everything else depends on.
2. **Then the routes/logic** that use them.
3. **Then prove it** with the phase's test round (+ unit tests where logic is tricky).
4. **Only then** move on. Each phase leaves you with something that *runs and is tested*, so you're never building on sand. That single discipline is what separates this from how JobPilot was built.
