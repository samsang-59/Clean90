# Execution Camp — Function Walkthroughs (deep, concrete)

> A learning companion to `03-controllers.md`. Where that doc gives the *map* ("x does y"), this traces **every function step by step with real numbers**, so you understand the *machine*. Two recurring users:
> - **Riya** — user id 1, on the **No Sugar** track.
> - **Arjun** — user id 2, on the **ALL** (hardcore) track.
>
> Read a function's spec in `03-controllers.md`, then read its trace here.

---

## Part 1 — Pure helpers (no database)

These are tiny and deterministic: same input → same output, always.

**`phaseForDay(day)`** — which phase is a given day in?
- Riya is on day **23**. `ceil(23 / 10)` = 3 → **Phase 3**.
- Day 10 → `ceil(1.0)` = 1 (still Phase 1). Day 11 → `ceil(1.1)` = 2 (Phase 2 begins). Day 90 → 9.

**`graceFor(phase)`** — how many off-days are allowed in that phase?
- `graceFor(3)` looks up the table `{1:5, 2:4, 3:3, ...}` → **3**.
- `graceFor(6)` → **0** (from Phase 6 on, one slip ends you).

**`phaseDayRange(phase)`** — which day-numbers belong to a phase? (used to count off-days *within* the current phase)
- `phaseDayRange(3)` → `[(3-1)*10+1, 3*10]` = **[21, 30]**. So "off-days in Phase 3" means off check-ins on days 21–30.

**`tasksForTrack(track)`** — what must the user mark each day?
- `tasksForTrack('no_sugar')` → `['no_sugar']` (Riya marks one thing/day).
- `tasksForTrack('all')` → `['no_sugar', 'no_junk', 'workout']` (Arjun marks three things/day).

**`todayTZ()`** — today's date in Asia/Kolkata.
- Returns e.g. `'2026-07-05'`. (Not SQLite's UTC clock — so an 11pm check-in in India stays on today, not tomorrow.)

**`addDays(date, n)`** — date math.
- `addDays('2026-07-05', 14)` → `'2026-07-19'` (used for cooldown).

**`dayNumber(startDate, date)`** — which day of the run is a calendar date?
- Riya started `'2026-06-28'`. Today is `'2026-07-05'`. That's 7 days later → **day 8** (`1 + 7`).

**`isRestDay(enrollment, date)`** — is the workout excused today?
- Arjun set `rest_days = 'sun'`. `'2026-07-05'` is a Sunday → **true** (his workout isn't expected). A Monday → **false**.

**`dayIsCompliant(enrollment, day, checkins)`** — was a whole day "clean"?
- Riya, day 8, No Sugar: her only task `no_sugar` is `done` → **true**.
- Arjun, day 8 (a Monday), ALL: `no_sugar` done, `no_junk` done, but `workout` off → **false** (all three expected, one missed).
- Arjun, on a **Sunday** rest day: `no_sugar` done, `no_junk` done, workout `rest` (excused) → **true** (workout wasn't expected, and the two that were are done).

---

## Part 2 — AuthController

**`register({ email, password, displayName })`** — Riya signs up.
1. Lowercase the email → `riya@x.com`. Validate shape (zod).
2. Query users for that email → **none** found. (If one existed → throw `409 EMAIL_TAKEN`.)
3. `hashPassword('secret123')` → `'$2a$10$....'` (bcrypt; the plain password is never stored).
4. Insert the user → gets `id = 1`.
5. `signToken({ userId: 1 })` → a JWT string.
6. Return `{ token, user: { id:1, email:'riya@x.com', displayName:'Riya' } }` with **201**. Note: no `password_hash` in the response, ever.

**`login({ email, password })`** — Riya returns the next day.
1. Find user by `riya@x.com` → user 1.
2. `verifyPassword('secret123', storedHash)` → **true**. (If user missing *or* password wrong → throw `401`, same message either way so you can't probe which emails exist.)
3. `signToken({ userId: 1 })` → fresh JWT.
4. Return `{ token, user }`.

**`me()`** — the app reloads and wants to restore the session.
1. The request carries `Authorization: Bearer <jwt>`. `requireAuth` runs first: `verifyToken` → `{ userId: 1 }` → loads user 1 → sets `req.user`.
2. `me` simply returns `req.user`'s safe profile. This is how the frontend knows "you're still logged in as Riya."

---

## Part 3 — TracksController

**`listTracks()`** — the enroll screen needs its options.
1. No DB. Return the four options `[no_sugar, no_junk, workout, all]` (each with a label, type, and whether it needs a `routine_mode`), plus the phase config `{ count: 9, days: 10, grace: {1:5,...,9:0} }`.
2. The frontend renders four cards from this. (Static data — that's why it's the simplest controller.)

---

## Part 4 — EnrollmentController

**`enroll({ track, routineMode? })`** — Riya picks No Sugar.
1. Validate `track` is one of the four. `no_sugar` ✓.
2. Does this track need a routine? No Sugar → no, so force `routine_mode = null`. *(If Arjun picks Workout or ALL, `routineMode` must be `guided` or `own`, else → `400`.)*
3. Does Riya already have an **active** run? Query → none. (If yes → `409`; the DB's partial-unique index is the backstop.)
4. Is Riya in **cooldown**? Look at her latest `eliminated` run's `cooldown_until` vs `todayTZ()` → none. (If `cooldown_until` is in the future → `403` with that date.)
5. Insert `{ user_id:1, track:'no_sugar', routine_mode:null, status:'active', start_date:'2026-07-05', current_day:1, current_streak:0 }`.
6. Return the fresh state: Phase 1, Day 1, grace left 5, streak 0. **201**.

**`getMyEnrollment()`** — Riya opens her dashboard on day 8.
1. Load her `active` run. (If none: return her latest eliminated run's `{ cooldownUntil }` so the UI can show the lockout, or `null` if she's never enrolled.)
2. Derive everything the dashboard shows:
   - `current_phase` = `phaseForDay(8)` = **1**.
   - `graceUsed('no_sugar')` = count her `off` check-ins on days 1–10 (Phase 1's range). Say she cheated once (day 5) → **1**.
   - `graceLeft` = `graceFor(1) - 1` = `5 - 1` = **4**.
   - `daysLeft` = `90 - 8` = **82**.
   - `current_streak` (from the column) = **3** (clean days 6, 7, 8 since her day-5 slip).
   - `compliance_rate` = `compliantDays / 8 × 100` = `7 / 8 × 100` = **87.5%**.
   - `standing` = the leaderboard number.
3. Return all of it. Nothing here is stored pre-computed except the raw counters — it's derived on the spot, so it's always honest.

---

## Part 5 — CheckinController

**`submitCheckin({ task, status, note? })`** — the elimination case (Riya, Phase 1, already cheated 5 days).
1. Load Riya's active run. ✓ (none → `404`).
2. Is `task = 'no_sugar'` valid for her track? `tasksForTrack('no_sugar')` = `['no_sugar']` → ✓ (else `400`).
3. `today = '2026-07-05'`, `day = dayNumber(start, today)` = **8**; guard `1 ≤ 8 ≤ 90` ✓ and run is active ✓.
4. Upsert the check-in `(run, day 8, no_sugar) = off`, `source:'user'`.
5. Recount `graceUsed('no_sugar')` in Phase 1 (days 1–10) → now **6**.
6. Compare: `6 > graceFor(1)` → `6 > 5` → **true**.
7. **Eliminate:** `status='eliminated'`, `eliminated_at='2026-07-05'`, `cooldown_until = addDays(today,14) = '2026-07-19'`.
8. Recompute streak (moot now) and return the state with an `eliminated` flag → UI shows "Eliminated. Come back July 19."

*(The non-fatal case is identical through step 6, except `graceUsed` is, say, 3, `3 > 5` is false, so it just updates the streak and returns normally.)*

**`getCheckins()`** — the dashboard's calendar view.
1. Load the active run's check-ins, ordered by `day_number, task`.
2. Return them; the UI paints each day green (done) or red (off). For Arjun (ALL) a day has three cells, one per task.

---

## Part 6 — LeaderboardController

**`getLeaderboard({ track: 'no_sugar' })`** — the No Sugar board.
1. Validate track. Select **all** `no_sugar` runs — active, eliminated, and completed.
2. For each run, load its check-ins and compute `standing`:
   - **Riya**: compliance 87.5%, phase 1, streak 3 → `87.5×1 + 1×8 + 3×1.5` = **100**.
   - **Some veteran**: compliance 100%, phase 4, streak 35 → `100 + 32 + 52.5` = **184.5**.
   - **An eliminated user**: frozen at their final numbers, say **138** — still listed, marked `frozen: true`.
3. Sort by standing descending → veteran (184.5), eliminated (138), Riya (100).
4. Paginate and return rows with `{ displayName, standing, current_phase, current_day, status, frozen }`. Arjun never appears here — he's on the **ALL** board (a separate call `track: 'all'`).

---

## Part 7 — Services

### `rollover.js` — the nightly engine

**`runRollover(forDate)`** — the cron fires at 00:05.
1. `forDate = todayTZ()`. Load every `active` enrollment (Riya, Arjun, …).
2. Call `processEnrollment(e, forDate)` for each. That's it — it's just the loop; the brains are below.

**`processEnrollment(enrollment, forDate)`** — normal night (Riya).
- Riya's `last_rollover_date` = day 7's date; `forDate` = day 8's date.
- **Idempotency check:** is `last_rollover_date ≥ forDate`? No (7 < 8) → proceed. *(If the cron somehow ran twice tonight, the second run would see `8 ≥ 8` and return instantly — no double-counting.)*
- Process day **8**:
  1. Task `no_sugar`: did Riya check in for day 8? If she did (`done`), keep it. If she forgot, **insert `off`, `source:'auto'`** (no check-in = off).
  2. `graceUsed('no_sugar')` in Phase 1 → say 2. `2 > graceFor(1)=5`? No → not eliminated.
  3. Update `current_streak` via `dayIsCompliant` (day 8 clean? if done, streak +1).
  4. `current_day = 8`. Not 90, so not completed.
  5. `last_rollover_date = '2026-07-05'`.

**`processEnrollment` — elimination case (Arjun, ALL, Phase 6).**
- Arjun is on day **51** (Phase 6, `graceFor(6) = 0`). He logged sugar and junk as `done` but **forgot to log his workout.**
1. Tasks are `[no_sugar, no_junk, workout]`. Sugar ✓ done, junk ✓ done, workout → no check-in → **auto-insert `off`**.
2. `graceUsed('workout')` in Phase 6 (days 51–60 so far: just day 51) → **1**. `1 > 0`? **Yes.**
3. **Eliminate:** `eliminated_at = day 51's date`, `cooldown_until = +14`. Because it's ALL, one task busting ends the whole run.
4. Stop; set `last_rollover_date`.

**`processEnrollment` — rest day (Arjun, ALL, `rest_days='sun'`).**
- It's Sunday, day 20. Arjun logged sugar and junk `done` but didn't log a workout (it's his rest day).
1. Tasks `[no_sugar, no_junk, workout]`. Sugar ✓, junk ✓. Workout has no check-in → but `isRestDay(Arjun, Sunday)` is **true**, so auto-insert `status:'rest'` (not `off`).
2. `graceUsed('workout')` ignores `rest`, so **no grace is spent** — he's safe.
3. `dayIsCompliant(day 20)` → sugar+junk done, workout excused → **true**, so his **streak keeps going**.
4. Advance to day 20 normally. A rest day cost him nothing — exactly the point.

**Catch-up power:** if the server was down for 3 days, `forDate` is 3 days ahead of `last_rollover_date`. The loop runs days N+1, N+2, N+3 **in order**, filling auto-offs (and rest days) and checking elimination each day — so a missed cron never corrupts the state.

### `scoring.js` — the standing

**`standingForRun(enrollment, checkins)`** — Riya on day 8.
1. `complianceRate` → below = 87.5.
2. `phaseForDay(8)` = 1.
3. `current_streak` = 3.
4. `87.5 × 1.0 + 1 × 8 + 3 × 1.5` = 87.5 + 8 + 4.5 = **100**.

**`complianceRate(enrollment, checkins)`** — how clean is the run?
1. `compliantDays` (below) → 7 of 8 days clean.
2. `7 / 8 × 100` = **87.5%**.

**`compliantDays(enrollment, checkins)`** — count clean days.
1. For each day 1..`current_day`, call `dayIsCompliant`.
2. Riya (single task): a day is clean if `no_sugar` was `done`. She had 1 off day → **7** clean of 8.
3. Arjun (ALL): a day is clean only if *all three* tasks were `done` — much harder, which is the whole point of hardcore mode.

---

*The pattern to notice across all of them: controllers **orchestrate** (load → check → act → return); the real rules live in small pure helpers (`phaseForDay`, `graceFor`, `tasksForTrack`, `dayIsCompliant`). When we build, each of these becomes ~5–20 lines of real code, and we'll trace the actual lines the same way.*
