# Execution Camp — 03 Controllers (logic)

> Fourth planning doc. Every backend operation specced as **Input → Output → Work** *before* it's implemented — the single most useful habit from CleanPlates. "Controller" = a router file + its logic; shared logic lives in services/engine. Written against `02-models.md`.
>
> **Convention:** `name(input) → output | work`. `(auth)` = requires a valid JWT (`requireAuth`); everything else is public. All inputs are validated by the matching `04-schemas.md` schema first; validation failure → `400`.

---

## Pure helpers first (no DB) — `engine/phases.js`, `core/time.js`

These underpin every controller; define them before the controllers that call them.

**`engine/phases.js`** (pure, already stubbed):
| Fn | In → Out | Work |
|---|---|---|
| `phaseForDay(day)` | `1..90 → 1..9` | `min(9, ceil(day/10))` |
| `graceFor(phase)` | `1..9 → int` | grace budget table `{1:5,2:4,3:3,4:2,5:1,6:0,7:0,8:0,9:0}` |
| `phaseDayRange(phase)` | `1..9 → [firstDay,lastDay]` | `[(phase-1)*10+1, phase*10]` |
| `tasksForTrack(track)` | `TRACK → TASK[]` | `all → [no_sugar,no_junk,workout]`; single → `[track]` |

**`core/time.js`** (pure, server-TZ = Asia/Kolkata — **new file**):
| Fn | In → Out | Work |
|---|---|---|
| `todayTZ()` | `→ 'YYYY-MM-DD'` | today's calendar date in the server TZ (never `datetime('now')`) |
| `addDays(date, n)` | `('YYYY-MM-DD', int) → 'YYYY-MM-DD'` | date arithmetic (cooldown = +14) |
| `dayNumber(startDate, date)` | `(date, date) → int` | `1 + days between` — a run's day number for a calendar date |
| `isRestDay(enrollment, date)` | `→ bool` | true if the date's weekday ∈ `enrollment.rest_days` (workout excused that day) |
| `dayIsCompliant(enrollment, day, checkins)` | `→ bool` | true if every **expected** task that day is `done` — the workout task is **not expected** on a rest day (a `rest` entry is excused, not required) |

---

## 1. AuthController — `routes/auth.js` (+ `core/auth.js`)

| Function | Input | Output | Work |
|---|---|---|---|
| `register` | `{ email, password, displayName }` | `{ token, user }` (201) | lowercase+validate email → **409** if email already exists → `hashPassword` (bcrypt) → insert user → `signToken({userId})` → return token + **safe** user (never `password_hash`) |
| `login` | `{ email, password }` | `{ token, user }` | find user by lowercased email → if missing or `verifyPassword` fails → **401** (same message, don't leak which) → `signToken` → return token + safe user |
| `me` | `(auth)` | `{ user }` | return `req.user` safe profile (used by the frontend to restore the session on reload) |

`core/auth.js` helpers: `hashPassword`, `verifyPassword`, `signToken`, `verifyToken`.

## 2. TracksController — `routes/tracks.js`

| Function | Input | Output | Work |
|---|---|---|---|
| `listTracks` | — (public) | `{ tracks, phases }` | return the 4 track options (id, label, type, whether it needs `routine_mode`) + phase config (`{ count:9, days:10, grace: GRACE_BUDGET }`) from `engine/phases.js` + `constants`. Static; no DB |

## 3. EnrollmentController — `routes/enrollments.js`

| Function | Input | Output | Work |
|---|---|---|---|
| `enroll` | `(auth) { track, routineMode?, restDays? }` | `Enrollment` (201) | validate `track ∈ TRACK`; if `track ∈ {workout, all}` require `routineMode ∈ {guided, own}` and accept `restDays` (0–2 valid WEEKDAYs) else force both `null`; **reject 409** if the user has an `active` enrollment (the partial-unique index also guards this); **reject 403** if the user is in **cooldown** (their latest `eliminated` run has `cooldown_until > todayTZ()`) — return `{ cooldownUntil }`; insert `{ user_id, track, routine_mode, rest_days, status:'active', start_date: todayTZ(), current_day:1, current_streak:0 }`; return with derived state. *(Restart after cooldown is just calling `enroll` again — no separate endpoint.)* |
| `getMyEnrollment` | `(auth)` | `EnrollmentState \| { cooldownUntil } \| null` | load the user's `active` enrollment; if none, return their latest `eliminated` run's `{ cooldownUntil }` (so the UI can show the lockout) or `null`; for an active run compute **derived** state: `current_phase`, per-task `graceUsed`/`graceLeft`, `daysLeft`, `current_streak`, `compliance_rate`, `standing`. Powers the dashboard |

## 4. CheckinController — `routes/checkins.js`

| Function | Input | Output | Work |
|---|---|---|---|
| `submitCheckin` | `(auth) { task, status, note? }` | `{ checkin, enrollment }` | load the user's `active` enrollment → **404** if none; verify `task ∈ tasksForTrack(track)` → **400** if not; compute `today = todayTZ()` and `day = dayNumber(start_date, today)`, guard `1 ≤ day ≤ 90` and status active; **upsert** the check-in `(enrollment_id, day, task)` with `status`, `source:'user'`, `note` (unique key → overwrite allowed until day rolls over); recompute `graceUsed(task)` in `current_phase`; **if `graceUsed > graceFor(phase)` → eliminate** (`status:'eliminated'`, `eliminated_at:today`, `cooldown_until: addDays(today,14)`); recompute `current_streak`; return the check-in + fresh enrollment state (including an `eliminated` flag) |
| `getCheckins` | `(auth)` | `Checkin[]` | the active enrollment's check-ins ordered by `day_number, task` — for the calendar/history view |

## 5. LeaderboardController — `routes/leaderboard.js`

| Function | Input | Output | Work |
|---|---|---|---|
| `getLeaderboard` | `(auth) { track, page?, size? }` | `RankedRow[]` | validate `track ∈ TRACK`; select **all** enrollments for that track (active + eliminated + completed); for each, load its check-ins and compute `standing` via `ScoringService`; attach `{ displayName, current_phase, current_day, status, frozen: status==='eliminated' }`; sort by `standing` desc; paginate; return. Eliminated runs appear **frozen** at their final standing |

## 6. Services (shared logic)

### `services/rollover.js` — the daily engine

| Function | Input | Output | Work |
|---|---|---|---|
| `runRollover` | `forDate = todayTZ()` | `void` | for every `active` enrollment → `processEnrollment(e, forDate)`. Called by the scheduler and by tests |
| `processEnrollment` | `(enrollment, forDate)` | `void` | **idempotent:** if `last_rollover_date ≥ forDate` return. Else for each day `d` from `last_rollover_date+1` … `forDate`: (1) for each task in `tasksForTrack(track)` ensure a check-in for `(d, task)` — insert `source:'auto'` if missing, with `status:'off'` **unless** it's the workout task and `isRestDay(enrollment, dateOf(d))`, in which case `status:'rest'` (no grace cost); (2) for each task compute `graceUsed` in `phaseForDay(d)` (`rest` never counts) — **if any `> graceFor(phase)` → eliminate** (`eliminated_at:d`, `cooldown_until: addDays(d,14)`), set `last_rollover_date:d`, stop; (3) else update `current_streak` (using `dayIsCompliant`; a rest day does not break it); (4) set `current_day:d`; if `d === 90` → `status:'completed'`, `completed_at:d`; (5) set `last_rollover_date:d` |

*Grace resets per phase automatically:* `graceUsed` only counts `off` check-ins whose `day_number` falls in the **current** phase's range, so a new phase starts fresh.

### `services/scoring.js` — the standing

| Function | Input | Output | Work |
|---|---|---|---|
| `standingForRun` | `(enrollment, checkins)` | `number` | `complianceRate(...) * 1.0 + phaseForDay(current_day) * 8 + current_streak * 1.5` |
| `complianceRate` | `(enrollment, checkins)` | `0..100` | `compliantDays / current_day * 100` |
| `compliantDays` | `(enrollment, checkins)` | `int` | count of days `1..current_day` where `dayIsCompliant` (all the run's tasks `done`) |

## 7. Cross-cutting behaviors (apply in every controller)

- **Validate → authorize → act.** zod schema first (`400`), then `requireAuth`/ownership, then the work.
- **Ownership:** enrollment/check-in handlers only touch the caller's own rows (`user_id === req.user.id`) → else `404`. Leaderboard is read-only and cross-user by design.
- **Derived, never client-set:** clients send intents (`enroll`, `check in`); phase/grace/standing/status are computed here.
- **Errors** thrown with `.status`/`.code`, serialized by the central handler (`409 EMAIL_TAKEN`, `403 IN_COOLDOWN`, `404 NO_ACTIVE_ENROLLMENT`, …).
- **Elimination can fire in two places:** synchronously on `submitCheckin` (logging an over-budget `off`), and during `rollover` (auto-off pushing a task over budget). Both use the identical rule.

## 8. Scale notes (v1 is fine; growth paths noted)
- **`getLeaderboard` is the one to watch.** v1 loads each run's check-ins to compute standing (an N+1 pattern). Fine at hundreds–thousands of runs. **Growth path** (same as `02 §9`): read a denormalized `standing` column (updated at check-in + rollover) and just `ORDER BY standing LIMIT/OFFSET` — no per-run check-in load. Until then, keep it correct-and-simple.
- **`runRollover` is a single daily pass over all active runs.** Fine for a modest user base. **Growth path:** process in batches (paginate active runs) or move to a job queue (`01 §6`) so one big nightly job can't time out. `processEnrollment` is already per-enrollment and idempotent, so batching/queuing is a drop-in change, not a rewrite.
- **Everything else is O(1)-ish per request** (single-run reads keyed by indexed columns), so no other endpoint is a scale risk in v1.

---

*Next: `04-routes.md` (method/path/auth per endpoint) + `05-schemas.md` (the zod contracts), then `06-phase-wise-plan.md`.*
