# Round 2 Report — Tracks & Enrollment (Phase 2)

**Date:** 2026-07-27
**Target host:** http://localhost:5192 (local backend, Phase 2)
**Status:** ✅ PASSING
**Executed:** 12 · **Passed:** 12 · **Failed:** 0

> Run against the Phase 2 server (`routes/tracks.js`, `routes/enrollments.js`, `db.js` enrollments/checkins tables, `core/time.js`, `engine/phases.js`). Separate fresh users were registered for the valid-run cases (2, 4, 5) because only one active enrollment is allowed per user; a shared "test" user was used for the validation-failure cases. Test DB was a throwaway file (`DB_FILE`), so the dev database is untouched.

## Issues Discovered

None. Every case matched `09-api-testing-plan.md` Round 2 and the enrollment rules in `03-controllers.md` / `05-schemas.md`.

## Test Cases

| # | Method | Endpoint | Case | Expected | Actual | Pass | Notes |
|---|---|---|---|---|---|---|---|
| 1 | GET | /api/v1/tracks | menu, public | 200 | 200 | ✅ | 4 tracks + phases + restDays; no token needed |
| 2 | POST | /api/v1/enrollments | valid food (no_sugar) | 201 | 201 | ✅ | phase 1, day 1, grace 5/5, restDays `[]` |
| 3 | POST | /api/v1/enrollments | workout, no routineMode | 400 | 400 | ✅ | refine: routineMode required |
| 4 | POST | /api/v1/enrollments | workout, routineMode own | 201 | 201 | ✅ | routineMode stored |
| 5 | POST | /api/v1/enrollments | all, own, restDays [sun] | 201 | 201 | ✅ | **three** grace keys returned |
| 6 | POST | /api/v1/enrollments | restDays [sat,sun,mon] | 400 | 400 | ✅ | schema max(2) |
| 7 | POST | /api/v1/enrollments | food + routineMode | 400 | 400 | ✅ | refine: extras not allowed on food |
| 8 | POST | /api/v1/enrollments | track "banana" | 400 | 400 | ✅ | enum rejects unknown track |
| 9 | POST | /api/v1/enrollments | second run while active | 409 | 409 | ✅ | `code:"ACTIVE_EXISTS"` |
| 10 | POST | /api/v1/enrollments | no token | 401 | 401 | ✅ | `code:"NO_TOKEN"` |
| 11 | GET | /api/v1/enrollments/me | active run | 200 | 200 | ✅ | derived phase/day/grace/daysLeft |
| 12 | GET | /api/v1/enrollments/me | no token | 401 | 401 | ✅ | `code:"NO_TOKEN"` |

## Observations (behaviour confirmed)

- **ALL track returns three independent grace budgets** (`no_sugar`, `no_junk`, `workout`), each 5/5 at day 1 — the per-task engine works.
- **Food tracks store nothing extra** — `routineMode:null`, `restDays:[]` in the response; the insert forces NULL.
- **Derived, never client-set** — `currentDay`, `status`, `startDate`, `grace` are all computed server-side; the client only sends `track` (+ routine/rest for workout/all).
- **Validation happens before state checks** — malformed bodies get 400 regardless of the user's run state (validation is outside the try/catch, ahead of the 409/403 gates).
- **`complianceRate` / `standing` are `null`** by design — they arrive in Phase 4 (`services/scoring.js`).

## Suggested Fixes

None required for Round 2.

## Definition of Done

Round 2 report shows **all 12 cases passing** → Phase 2 exit check met. Cleared to begin **Phase 3 — Check-ins, Rollover engine, Scheduler**.

> Note: `cooldown` (403 `IN_COOLDOWN`) is exercised in Round 3 after an elimination exists; in Phase 2 there is no way to produce an eliminated run yet, so it is verified there.
