# Execution Camp — Doc 09: Implementation Plan (Phase-Wise Build)

*Status: ACTIVE (2026-09-16). The build plan for turning the locked design (Docs 01–08) into working code. This doc does not add or change any design decision — it sequences the coding, defines what "done" means per phase, and sets the working mode with the in-editor assistant. Backend fully before frontend (per Doc 01).*

---

## How to use this plan (working mode — read first)

This is a **hand-coded** build. Sangram writes the code to build code-writing expertise and to own a product he will launch and maintain. The in-editor assistant (Claude in VS Code) is a **mentor and reviewer**, not the author. For every file the plan marks three columns:

- **YOU implement** — the logic and structure: SQL queries, transaction bodies, service flow, controller/router wiring, the scoring math. This is where the learning is; type it yourself.
- **Assistant scaffolds** — the boring syntax: import lines, `try/catch` wrappers, config plumbing, Zod boilerplate, the `pg` pool call shape. Ask for these; don't waste time memorizing them.
- **Assistant reviews for** — after YOU finish a layer, the assistant reviews it against the design docs and reports bugs with the *why*, PR-style. Fix them yourself.

**Rhythm per layer:** you write → assistant reviews → you fix → run the exit tests → next layer. Do not move to the next layer until the current one's exit tests pass. Testing strategy per phase is discussed live when we reach it.

**Build direction:** bottom-up foundation (Phase 0), then **vertical slices** (Phases 1–5) — each slice is a full `repository → service → controller → validator → route` path you can hit with Supertest before moving on. Feedback every phase, not only at the end.

---

## Global conventions (hold these every layer)

- **ESM everywhere** (`import`/`export`); `"type": "module"` already set.
- **Async/await for all I/O.** Every repo function and every service that calls one is `async`. No callbacks, no `.then` chains.
- **Postgres via raw `pg`** — hand-written SQL, no query builder (Doc 08 §1).
- **Every user value is a `$n` placeholder** (Doc 08 §4). Only code-controlled constants (`status = 'active'`) may be literals.
- **Services return result objects, never throw** for handled failures (Doc 07 §2): `{ ok: true, ... }` / `{ ok: false, field?/code? }`. The controller maps to HTTP.
- **Repos** return `rows[0] || null` (single), `rows` (multi), and only what the caller needs on writes. **Never return `password_hash`.**
- **`scoring` functions are pure** (Doc 07 §3): data in as arguments, numbers out, no DB access inside.
- **Ownership by derivation** (Doc 06 pattern 3): find rows by the token's `user_id`, never a client-supplied id.
- **Server-derived fields are never accepted from the client** (`user_id`, `ruleset_id`, `attempt_number`, `start_date`, `status`, `day_number`).

### File-name mapping (existing convention → Doc 08 concept)

The repo already uses `xxxRepository.js` / `xxxService.js` / `xxxController.js` / `xxxValidator.js`. Keep that convention; it maps to Doc 08's `user.repo` etc. one-to-one.

---

## Phase 0 — Foundation & teardown

**Goal:** delete the legacy SQLite scaffold, stand up the Postgres foundation everything else sits on, and prove the pure scoring math with unit tests before any DB wiring.

### Teardown (delete — these are the old SQLite design)

| Delete | Why |
|---|---|
| `data/executioncamp.sqlite*`, the `.fuse_hidden*` files | SQLite DB artifacts — design is Postgres now |
| `models/` (userModel, enrollmentModel, checkinModel, tableUtils) | SQLite table helpers; the design has no `models` layer |
| `engine/phases.js` | legacy "grace-budget" phase model; phase logic now lives in `scoring.resolvePhase` |
| `core/time.js` | superseded; timezone is one config value (Doc 07) |
| `_demo_temp.mjs` | scratch file |
| `package.json` `--experimental-sqlite` scripts | switching to `pg` |
| `STRUCTURE.md` stale build-order block | points at a deleted plan; rewrite in Phase 6 |

### Build (create / rewrite)

| File | YOU implement | Assistant scaffolds |
|---|---|---|
| `package.json` | choose scripts you want (`dev`, `test`, `db:migrate`, `db:seed`) | add deps (`pg`, `jest`, `supertest`, `cross-env`), remove sqlite flags, Jest+ESM config (the Doc 02 gotcha) |
| `db.js` | — | `pg` `Pool` from `DATABASE_URL`, export `pool` |
| `core/config.js` | list the env keys you need | typed reader for `PORT`, `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRY=7d`, `ROLLOVER_TZ=Asia/Kolkata`, `ROLLOVER_CRON` |
| `core/auth.js` | — (library calls) | `hashPassword`/`verifyPassword` (bcrypt, **salt rounds 10**), `signToken`/`verifyToken` (payload `{ user_id }` only, 7-day expiry) |
| `middleware/auth.js` | — | `requireAuth`: read `Authorization: Bearer`, verify, attach `req.userId`, else 401 |
| `middleware/error.js` | — | central error handler (last middleware) |
| `db/schema.sql` | **write the DDL** from Doc 03 — every table, type, `CHECK`, and the three indexes | review column types/constraints against Doc 03 |
| `db/seed.sql` | **write the seed** — `standard_90` ruleset + 9 `phase_rule` rows + 5 `track` rows | check the seed values match Doc 03 tables |
| `services/scoring.js` | **write all 4 pure functions (core)** | nothing — this is yours end to end |
| `index.js` | mount order (you decide) | app bootstrap skeleton: json body parser, cors, mount routers (added per phase), error handler last |

### Schema — the non-negotiable bits (from Doc 03)

- `INT GENERATED ALWAYS AS IDENTITY` PKs (not `SERIAL`).
- Unique indexes on `lower(email)` and `lower(display_name)` — **give them explicit names** (`user_email_unique`, `user_display_name_unique`); Phase 1's `23505` catch matches those exact names.
- `enrollment`: partial unique index `one_active_per_user ON enrollment(user_id) WHERE status='active'`; partial index `enrollment_leaderboard ON enrollment(track_id) WHERE status='active'`.
- `checkin`: `UNIQUE(enrollment_id, day_number)`.
- `rest_day`: `UNIQUE(enrollment_id, task, day_number)`.
- `all_task_detail`: `UNIQUE(checkin_id, task)`.
- All the `CHECK` constraints (status enums, `> 0`, `>= 0`).
- `"user"` must be double-quoted (reserved word).

### `scoring.js` contracts (Doc 07) — implement exactly these signatures

```
computeStreak(checkinRows) -> { current, best, bestReachedDay }
  clean -> current+1 ; rest -> unchanged ; off -> current=0
  track best = max(best,current); when current STRICTLY exceeds old best,
  set bestReachedDay = that row's day_number (first time only, ties never overwrite)

resolvePhase(rulesetPhases, currentDay) -> { phaseNumber, start, end, cheatAllowance }
  cumulative walk: start = (sum earlier day_length)+1 ; end = start + day_length-1
  (works for fixed AND variable-length rulesets — do NOT hardcode (P-1)*10+1)

countOffsInWindow(checkinRows, start, end) -> cheatUsed   // count 'off' with day in [start,end]
rankPlayers(playersWithStats) -> ordered list, each tagged with rank
  comparator: (1) score desc, (2) totalCheats asc, (3) bestReachedDay asc
  shared ranks WITH gaps: rank = (players strictly ahead) + 1
```

### Exit tests (must pass before Phase 1)

- `npm run db:migrate && npm run db:seed` runs clean; the 3 indexes and 5+9 seed rows exist.
- **`scoring` unit tests green** — write a fake `checkinRows` array and assert: a `rest` holds the streak, an `off` resets `current` but keeps `best`, `bestReachedDay` is the first peak day; `resolvePhase` gives 1–10/11–20 for `[10×9]` **and** 1–5/6–12/13–15 for `[5,7,3]`; `rankPlayers` produces `…1,2,2,4…` on a score tie.
- Server boots; `GET /health` returns 200.

### Assistant reviews for
Hardcoded phase arithmetic; `bestReachedDay` overwritten on ties; salt rounds ≠ 10; JWT payload carrying `email`; index names in code ≠ DDL.

---

## Phase 1 — Auth (vertical slice)

**Goal:** register + login working end to end, JWT issued, `requireAuth` proven.

### Files & split

| File | YOU implement | Assistant scaffolds | 
|---|---|---|
| `repositories/userRepository.js` | the two SQL queries | `pg` call wrapper, return shaping |
| `services/authService.js` | register/login flow + the `23505` mapping decision | `try/catch`, bcrypt/JWT call syntax |
| `validators/authValidator.js` | the field rules (Doc 05) | Zod `.strict()` schema syntax |
| `controllers/authController.js` | outcome→status mapping table | thin request/response boilerplate |
| `routes/auth.js` | route list | `express.Router()` wiring |

### Contracts

```
userRepository.findUserByEmail(email)  -> SELECT * FROM "user" WHERE lower(email)=lower($1) -> row|null
userRepository.insertUser({email,username,password_hash,display_name})
   -> INSERT ... RETURNING id,email,username,display_name   (NEVER password_hash)

authService.register({email,username?,password,display_name})
   -> check email taken FIRST -> check display_name -> hash -> insert -> mint JWT
   -> {ok:true, token, user} | {ok:false, field:'email'|'display_name'}
   -> backstop: catch 23505 on the named index -> same conflict result
authService.login({email,password})
   -> fetch by email -> bcrypt-compare -> mint JWT
   -> {ok:true, token, user} | {ok:false}   (ONE generic failure — anti-enumeration)
```

Validators (Doc 05): register — `email` valid, `username` optional, `password` min 8, `display_name` 3–30. login — `email` valid, `password` non-empty (**not** min-8).

Controller HTTP (Doc 06): register 201+JWT / 409 `{field,message}` (both taken → `field:'email'`); login 200+JWT / 401 generic.

### Exit tests
Register 201 + token; duplicate email → 409 `field:email`; duplicate display_name → 409 `field:display_name`; login ok → 200 + token; wrong password → 401 generic (identical body to unknown-email); a protected probe route rejects a missing/bad token 401. Confirm `password_hash` never appears in any response.

### Assistant reviews for
`password_hash` leaking; login distinguishing "no email" from "wrong password"; email **not** checked before display_name; `23505` string ≠ DDL index name; JWT minted before the insert returns the id.

---

## Phase 2 — Tracks + Enrollment (vertical slice)

**Goal:** list/detail tracks; start a run (single or ALL) with rest days expanded and written atomically; `/me`.

### Files & split

| File | YOU implement | Assistant scaffolds |
|---|---|---|
| `repositories/trackRepository.js` *(new)* | `listTracks`, `getTrack` SQL | wrappers |
| `repositories/rulesetRepository.js` *(new)* | `getRulesetByName`, `getPhaseRules` SQL | wrappers |
| `repositories/enrollmentRepository.js` | the 5 reads + the **transaction** body | `pool.connect()`/`BEGIN`/`COMMIT`/`ROLLBACK`/`release()` skeleton |
| `repositories/transaction.js` | — | reusable txn helper if you want one |
| `services/trackService.js` | trivial passthrough | — |
| `services/enrollmentService.js` | `createEnrollment` flow + **`expandRestDays` (pure, core)** | try/catch, txn call plumbing |
| `validators/enrollmentValidator.js` | track enum + weekday rest rules | Zod conditional-shape syntax |
| `controllers/{track,enrollment}Controller.js` | outcome→status | boilerplate |
| `routes/{tracks,enrollments}.js` | route list | wiring |

### Contracts (Doc 07 / 08)

```
enrollmentRepository:
  getActiveEnrollment(userId)         -> WHERE user_id=$1 AND status='active' -> row|null
  getMostRecentEnrollment(userId)     -> ORDER BY created_at DESC LIMIT 1 -> row|null   (Phase 4 uses it)
  countPriorAttempts(userId,trackId)  -> COUNT(*) -> Number(...)
  getRestDaysForEnrollment(enrId)     -> rows
  updateEnrollmentStatus(enrId,status, db=pool)   -> UPDATE ... (no RETURNING)  // client-aware for Phase 3
  insertEnrollmentWithRestDays(enrollment, restDays)  // SELF-CONTAINED transaction:
     BEGIN -> INSERT enrollment RETURNING * -> loop INSERT rest_day (enrollment_id) -> COMMIT

enrollmentService.expandRestDays(startDate, totalDays, chosenWeekdays) -> [day_number]   (PURE)
   day 1 = start_date ; weekday(D) = (weekday(start) + (D-1)) mod 7
   ALL -> run twice (workout list + deep_work list), tag task
enrollmentService.createEnrollment(userId, body):
   pre-check one-active (+ partial-unique backstop) -> fill server-derived fields
   (ruleset_id=standard_90, attempt_number=prior+1, start_date=today, status=active)
   -> expandRestDays -> insertEnrollmentWithRestDays -> {ok:true,enrollment} | {ok:false}
enrollmentService.getMyRun(userId) -> active enrollment | null
```

Validator (Doc 05): `track` enum required; `no_sugar`/`no_junk` → **reject any rest field**; `workout`/`deep_work` → one weekday list, each `monday…sunday`, **≤3**, no dupes; `ALL` → two independent lists (workout, deep_work), same rules. `.strict()` so forbidden server fields are rejected.

Controller HTTP: create 201 / 409 (already active); `/me` 200 + enrollment **or 200 + null** (null is normal, not an error).

### Exit tests
Enroll single with 2 rest weekdays → correct `rest_day` rows (right day_numbers, ~one per matching weekday); enroll `ALL` with two lists → both tasks' rows; second active enroll → 409; sending `start_date`/`status` in body → rejected by `.strict()`; `/me` with no run → 200 null; kill the DB mid-insert (or force an error) → **no** orphan enrollment (rollback proven).

### Assistant reviews for
`expandRestDays` off-by-one (day 1 must be `start_date`, not `start_date+1`); rest rows written outside the transaction; accepting any server-derived field; forgetting `client.release()` in `finally`; avoidance track sneaking a rest list.

---

## Phase 3 — Check-ins (vertical slice — the resolution machine)

**Goal:** the daily mechanic: resolve a day (single + ALL), write atomically, and flip elimination in the same transaction.

### Files & split

| File | YOU implement | Assistant scaffolds |
|---|---|---|
| `repositories/checkinRepository.js` | 4 queries incl. the ALL parent→children write | client-aware wrappers (`db=pool`) |
| `services/checkinService.js` | **the whole resolution machine (core)** | Option-A txn skeleton, try/catch |
| `validators/checkinValidator.js` | the result-only rules | Zod syntax |
| `controllers/checkinController.js` | outcome→status | boilerplate |
| `routes/checkins.js` | route | wiring |

### Contracts (Doc 07 / 08)

```
checkinRepository:
  getCheckinsForEnrollment(enrId)  -> ORDER BY day_number ASC -> rows
  getCheckinByDay(enrId, day)      -> row|null   (already-checked-in pre-check)
  insertCheckin({...}, db=pool)                 (single track — one row)
  insertCheckinWithDetails(checkin, taskDetails, db=pool)  // parent RETURNING id -> 4 children

checkinService (common flow):
  getActiveEnrollment(userId)  (none -> {ok:false, code:'no_active'} -> 409)
  day_number = today - start_date + 1
  already-checked-in: pre-check + UNIQUE backstop -> 409
  resolve -> write in ONE service-owned transaction (Option A) -> elimination
  return {ok:true, status, eliminated:boolean}

  SINGLE: body status clean|off. If day is a scheduled rest for the task -> 'rest'
          (ignore submitted); else submitted. Write one checkin (source:'user').
  ALL: stage1 resolve 4 tasks (sugar/junk=submitted; workout/deep_work: scheduled rest->'rest',
       not-rest+present->submitted, not-rest+omitted->REJECT 400);
       stage2 collapse over REQUIRED tasks only -> any off -> 'off', all clean -> 'clean'
       (day-status is NEVER 'rest'); stage3 write checkin + 4 all_task_detail atomically;
       stage4 elimination.

  elimination = resolvePhase + countOffsInWindow + (cheatUsed > allowance)  // STRICTLY greater
    computed in memory (offs in window + this off); only when resolved day is 'off'.
    If eliminated -> updateEnrollmentStatus(enrId,'eliminated', client) in the SAME txn.
```

Validator (Doc 05): single — `status` enum `clean|off` (client can **never** send `rest`). ALL — `sugar`,`junk` required `clean|off`; `workout`,`deep_work` optional `clean|off`. `.strict()`.

Controller HTTP: 201 + resolved day / 409 already-checked-in / 409 no-active / 400 incomplete ALL.

### Exit tests
Single clean → row `clean`; single off within allowance → `off`, not eliminated; single off on a scheduled rest day → written `rest`; ALL with one task off → day `off` + 4 detail rows; ALL live task omitted → 400; second check-in same day → 409; check-in with no active run → 409; drive offs past the phase allowance → `eliminated:true` **and** enrollment row flipped in one transaction (verify the flip persisted).

### Assistant reviews for
Elimination at `>=` instead of `>`; cheat window hardcoded instead of `resolvePhase` cumulative; ALL day-status coming out `rest`; rested tasks counted in the collapse; a nested `BEGIN` inside a repo when the service already owns the transaction; the status-flip landing in a *separate* transaction from the insert (the self-heal gap in Doc 08 §6).

---

## Phase 4 — Dashboard + Leaderboard (vertical slice)

**Goal:** the ranked board (top-N + my-rank) and the composed home screen, sharing one ranking implementation.

### Files & split

| File | YOU implement | Assistant scaffolds |
|---|---|---|
| `repositories/leaderboardRepository.js` *(new)* | the batched `LEFT JOIN` query | wrapper |
| `services/leaderboardService.js` | `assembleRankedTrack` + `getLeaderboard` shaping | boilerplate |
| `services/dashboardService.js` *(new)* | the status branch + active-path compose | boilerplate |
| `controllers/{dashboard,leaderboard}Controller.js` | outcome→status (dashboardController new) | boilerplate |
| `validators/leaderboardValidator.js` | track enum + limit/page coerce | Zod coerce syntax |
| `routes/{dashboard,leaderboard}.js` | routes (dashboard route new) | wiring |

### Contracts (Doc 07 / 08)

```
leaderboardRepository.getActivePlayersInTrackWithCheckins(trackId):
   SELECT e.id, e.user_id, u.display_name, c.day_number, c.status
   FROM enrollment e JOIN "user" u ON u.id=e.user_id
   LEFT JOIN checkin c ON c.enrollment_id=e.id
   WHERE e.track_id=$1 AND e.status='active'
   ORDER BY e.id, c.day_number      // flat rows; service groups by enrollment_id
   // LEFT JOIN so zero-checkin players stay on the board (streak 0)

leaderboardService.assembleRankedTrack(track)  (EXPORTED — dashboard reuses it):
   resolve track name->id (trackRepository.getTrack) -> batched query -> group by enrollment
   -> per player computeStreak (score + bestReachedDay) + totalCheats (offs over WHOLE run)
   -> rankPlayers(...) -> full ranked list
leaderboardService.getLeaderboard(track,{limit,page},userId):
   topN = offset page slice ; myRank = find userId in FULL list (null if absent)
   -> {ok:true, topN, myRank}   (empty board -> topN:[], myRank:null, still 200)
   row shape (lean): { rank, display_name, score }

dashboardService.getDashboard(userId):
   getMostRecentEnrollment -> branch on status:
     active -> compose: currentDay -> resolvePhase -> computeStreak -> countOffsInWindow
               -> cheatLeft ; rank = pluck my position from assembleRankedTrack
               payload: phase, day, cheatLeft, currentStreak, score(best), rank
     completed -> winner page data ; eliminated -> eliminated page ; none -> pick-a-challenge
   ONE fetch of check-ins reused for computeStreak AND countOffsInWindow (don't query twice)
```

Validator (Doc 05): `:track` enum of the 5; `limit` coerce int min 1 max 100 default 50; `page` coerce int min 1 default 1.

### Exit tests
Seed a few players; board orders by score desc; score tie broken by fewer total cheats, then by lower `bestReachedDay`; tied players get shared ranks with a gap; my-rank is my position when I'm in the track and `null` when I'm not; empty track → 200 with `topN:[]`, `myRank:null`; dashboard returns the right page shape for active/completed/eliminated/none; confirm only **one** DB round-trip fetches the field (no N+1).

### Assistant reviews for
Per-player queries (N+1) instead of the one batched join; `INNER JOIN checkin` dropping new players; `totalCheats` (whole run) confused with `cheatUsed` (phase window); dashboard duplicating ranking instead of calling `assembleRankedTrack`; check-ins fetched twice in the active path.

---

## Phase 5 — Nightly no-show job (the scheduled sweep)

**Goal:** every past day ends with exactly one `checkin` row, so streak/cheat/rank always read complete data. Reuses the Phase 3 elimination logic — no new rules.

### Files & split

| File | YOU implement | Assistant scaffolds |
|---|---|---|
| `services/rollover.js` | the sweep loop + resolution | txn/plumbing, date helpers |
| `workers/scheduler.js` | — | `node-cron` wrapper, tz-aware |
| `index.js` | start the scheduler on boot | wiring |

### Contract (Doc 07)

```
rollover (per active enrollment):
  find every past day with NO checkin row, in day order
  resolve each: scheduled rest -> 'rest' else 'off' ; ALWAYS source:'auto' ; NEVER 'clean'
    (ALL no-show collapses to 'off' — sugar/junk auto-off)
  run the SHARED elimination check as it goes; if an auto-off eliminates ->
    STOP materializing further days, mark 'eliminated'
  if not eliminated and currentDay > total_days -> mark 'completed'

scheduler: node-cron, runs 00:15 IST (grace 15 min), tz from config (ROLLOVER_TZ)
```

Infra (Doc 07): timezone is **one config value** every day-boundary calc reads (worldwide upgrade = per-user `timezone` column later). In-process `node-cron` for v1 (multi-instance double-fire is a documented later upgrade). The `UNIQUE(enrollment_id, day_number)` constraint already makes a late check-in racing the job safe (loser gets 409).

### Exit tests
A no-show on a normal day → auto `off` (`source:'auto'`); a no-show on a scheduled rest day → auto `rest`; enough auto-offs to exceed allowance → auto-`eliminated`, and sweep stops adding days past the elimination day; an enrollment reaching day > total_days with room to spare → `completed`; a no-show is **never** written `clean`; run the job twice → no duplicate rows (UNIQUE holds).

### Assistant reviews for
A no-show resolving to `clean`; the sweep re-implementing game rules instead of calling `resolvePhase`/`countOffsInWindow`/elimination; timezone read from more than one place; the job continuing to materialize days after an elimination.

---

## Phase 6 — Integration rounds & hardening

**Goal:** prove the whole API together and stress the must-never-break invariant (cheat accounting).

- **Supertest flows** — full journeys: register → login → enroll → check-in streak → eliminate → re-enroll → leaderboard/dashboard. Re-do the four testing rounds (`docs/testing/round_*`) against the new Postgres design.
- **Invariant stress** — assert elimination fires at *exactly* `> allowance` and never at `=`; a run that miscounts is a fail. Cross-check derived `cheat_used` against the raw `off` rows.
- **Cleanup** — rewrite `STRUCTURE.md` to the real structure; update `README.md` + `.env.example` (`DATABASE_URL`, `JWT_SECRET`, `ROLLOVER_TZ`, `ROLLOVER_CRON`); delete any remaining legacy references.

**Exit:** all rounds green; invariant tests pass; `.env.example` matches what the app reads.

---

## Phase 7 — Frontend (separate detailed plan when we reach it)

Backend fully done and tested first (Doc 01). Then the fully-responsive React + Vite + Tailwind frontend, **page by page against the tested API**, matching the saved high-fidelity design handoff (desktop + mobile). Detailed frontend phasing is its own planning session — not expanded here to keep the backend plan focused.

---

## Phase dependency map

```
P0 Foundation (db, schema, seed, scoring, middleware)
      │  everything depends on scoring + schema
      ▼
P1 Auth ──► P2 Tracks+Enrollment ──► P3 Check-ins ──► P4 Dashboard+Leaderboard
                                          │                    ▲
                                          └──► P5 Nightly job ─┘ (reuses P3 elimination + P4 has data to rank)
                                                        ▼
                                              P6 Integration & hardening
                                                        ▼
                                              P7 Frontend
```

Do them in order. Each of P1–P5 is independently testable the moment its route exists; don't advance on a red exit test.
