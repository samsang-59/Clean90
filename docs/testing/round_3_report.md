# Round 3 Report — Check-ins & Rollover engine (Phase 3)

**Date:** 2026-07-27
**Target host:** http://localhost:5199 (local backend, Phase 3)
**Status:** ✅ PASSING
**Executed:** 35 (9 HTTP + 26 engine) · **Passed:** 35 · **Failed:** 0

> Run against the Phase 3 server (`routes/checkins.js`, `services/rollover.js`, `workers/scheduler.js`, `core/time.js` daily helpers) with `engine/phases.js`. HTTP cases follow `09-api-testing-plan.md` Round 3; the rollover state machine is covered by direct **engine unit tests** (it isn't an endpoint). A throwaway DB (`DB_FILE`) was used, so the dev database is untouched. The elimination + cooldown pair (cases 7–8) was produced by seeding five prior `off` check-ins and back-dating `start_date` so "today" is day 6, then logging a sixth `off` over the Phase-1 budget of 5.

## Issues Discovered

None. Every case matched the Round 3 plan and the check-in / rollover rules in `03-controllers.md` and `05-schemas.md`. (One initial *test* assertion was wrong — it expected a rest day to preserve a streak without first logging the preceding workouts as `done`; the engine correctly counted those un-logged days as auto-`off`, which broke the streak. Fixed the test setup, not the code.)

## HTTP Test Cases — `POST/GET /api/v1/checkins`

| # | Method | Endpoint | Case | Expected | Actual | Pass | Notes |
|---|---|---|---|---|---|---|---|
| 1 | POST | /api/v1/checkins | valid `{no_sugar, done}` | 200 | 200 | ✅ | returns `{checkin, enrollment}`; `currentStreak` → 1 |
| 2 | POST | /api/v1/checkins | `status:"rest"` (system-only) | 400 | 400 | ✅ | zod STATUS enum rejects `rest` |
| 3 | POST | /api/v1/checkins | `task:"workout"` while on No Sugar | 400 | 400 | ✅ | `code:"TASK_NOT_IN_TRACK"` |
| 4 | POST | /api/v1/checkins | `task:"sleep"` (bad enum) | 400 | 400 | ✅ | zod TASK enum |
| 5 | POST | /api/v1/checkins | fresh user, no active run | 404 | 404 | ✅ | `code:"NO_ACTIVE_ENROLLMENT"` |
| 6 | POST | /api/v1/checkins | no token | 401 | 401 | ✅ | `code:"NO_TOKEN"` (requireAuth) |
| 7 | POST | /api/v1/checkins | log `off` past grace budget | 200 + eliminated | 200 | ✅ | `enrollment.eliminated=true`, `cooldownUntil` set (day 6 + 14) |
| 8 | POST | /api/v1/enrollments | re-enroll right after elimination | 403 | 403 | ✅ | `code:"IN_COOLDOWN"` |
| 9 | GET | /api/v1/checkins/me | history | 200 | 200 | ✅ | returns an array of check-ins |

## Engine Unit Tests — `processEnrollment` + pure helpers (26 assertions)

| Group | Cases | Result |
|---|---|---|
| **Boundaries** | `phaseForDay` 10→1 / 11→2 / 90→9; `graceFor` 5→1 / 6→0; `phaseDayRange(6)=[51,60]` | ✅ 6/6 |
| **Normal day** | day 1 `done` → `current_day=1`, active, streak 1, `last_rollover_date` set | ✅ 4/4 |
| **Missed day** | no check-in → auto `off` (`source:'auto'`), streak resets to 0 | ✅ 2/2 |
| **Rest weekday** | workout on a Sunday rest day → auto `rest` (no grace), stays active, streak preserved | ✅ 3/3 |
| **Elimination** | 6th `off` in Phase 1 → `eliminated`, `eliminated_at` = day 6, `cooldown_until` = +14 | ✅ 3/3 |
| **Idempotency** | run twice for same `forDate` → no duplicate check-ins, day unchanged | ✅ 2/2 |
| **Catch-up** | 3 missed days processed in order, each auto-`off`, `current_day` = 4 | ✅ 5/5 |
| **ALL mode** | one task over budget eliminates the whole run | ✅ 1/1 |

## Observations (behaviour confirmed)

- **No check-in = `off`** (`00-req §7`): rollover auto-inserts `off` (`source:'auto'`) for any un-logged task, and that off counts against the phase budget.
- **Rest days are neutral**: the workout task on a rest weekday auto-marks `rest`, which never eats grace and never breaks the streak (`dayIsCompliant` treats it as excused).
- **Per-task, any-breach elimination**: grace is counted per task within the *current* phase's day-range (so it resets each phase); exceeding it in any one task ends the whole run — synchronously on `submitCheckin` and during `rollover`, using the identical rule.
- **Idempotent + catch-up safe**: `last_rollover_date` short-circuits an already-processed date; a multi-day gap is replayed day-by-day in order, so a missed cron never corrupts state.
- **One round-trip dashboard update**: `submitCheckin` returns the saved check-in *and* the fresh `EnrollmentState` (with `eliminated` / `cooldownUntil`).
- **`complianceRate` / `standing` still `null`** by design — they arrive in Phase 4 (`services/scoring.js`).

## Suggested Fixes

None required for Round 3.

## Definition of Done

Round 3 report shows **all HTTP cases and engine unit tests passing** → Phase 3 exit check met. Cleared to begin **Phase 4 — Scoring & Leaderboard** (`services/scoring.js`, `routes/leaderboard.js`).
