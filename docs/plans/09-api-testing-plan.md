# Execution Camp — 09 API Testing Plan (rounds)

> The CleanPlates `api_testing_plan.md` equivalent. Testing is a **repeatable ritual**, not "click around." Each backend phase ends with its **round**; you run the round against the local server, then write a `round_N_report.md`. Re-run after every fix until green.

## Agent / self instructions
When running **Round N**:
1. Start the backend locally. Get a JWT by registering/logging in before testing protected routes.
2. For **every endpoint**, test three angles:
   - **Valid / happy path** → expect `200`/`201` + the right shape.
   - **Bad input** (missing field, wrong type, bad enum, out-of-range) → expect `400` (or `409`/`403`/`404` where it's a state rule).
   - **Unauthorized** (protected routes, no//bad token) → expect `401`.
3. Record **expected vs actual** status for each case.
4. Produce `round_N_report.md`: a table (Case · Expected · Actual · ✅/❌ · Notes) + **Issues Discovered** + **Suggested Fixes** (with snippets). 
5. Rollover/engine logic that isn't an endpoint is covered by **unit tests** (see Round 3).

Use `curl` or a small Python `requests` script (`run_round_N.py`).

---

## Round 1 — Auth  (after Phase 1)

| # | Call | Case | Expected |
|---|---|---|---|
| 1 | GET `/api/v1/health` | up | 200 `{ok:true}` |
| 2 | POST `/api/v1/auth/register` `{email,password,displayName}` | valid | 201 `{token,user}`, no password_hash |
| 3 | POST `/api/v1/auth/register` (same email again) | duplicate | 409 `EMAIL_TAKEN` |
| 4 | POST `/api/v1/auth/register` `{email:"bad"}` | bad email / missing fields | 400 |
| 5 | POST `/api/v1/auth/register` `{password:"123"}` | password < 8 | 400 |
| 6 | POST `/api/v1/auth/login` valid | happy | 200 `{token,user}` |
| 7 | POST `/api/v1/auth/login` wrong password | bad creds | 401 |
| 8 | POST `/api/v1/auth/login` unknown email | bad creds | 401 |
| 9 | POST `/api/v1/auth/login` missing password | bad input | 400 |
| 10 | GET `/api/v1/auth/me` with token | happy | 200 `{user}` |
| 11 | GET `/api/v1/auth/me` no token | unauth | 401 |
| 12 | GET `/api/v1/auth/me` garbage token | unauth | 401 |

## Round 2 — Tracks & Enrollment  (after Phase 2)

| # | Call | Case | Expected |
|---|---|---|---|
| 1 | GET `/api/v1/tracks` | happy | 200, 4 tracks + phases |
| 2 | POST `/api/v1/enrollments` `{track:"no_sugar"}` (auth) | valid food | 201, phase 1 day 1 |
| 3 | POST `/api/v1/enrollments` `{track:"workout"}` | missing routineMode | 400 |
| 4 | POST `/api/v1/enrollments` `{track:"workout",routineMode:"own"}` | valid workout | 201 |
| 5 | POST `/api/v1/enrollments` `{track:"all",routineMode:"own",restDays:["sun"]}` | valid ALL | 201, 3 grace keys |
| 6 | POST `/api/v1/enrollments` `{...,restDays:["sat","sun","mon"]}` | > 2 rest days | 400 |
| 7 | POST `/api/v1/enrollments` `{track:"no_sugar",routineMode:"guided"}` | extras on food | 400 |
| 8 | POST `/api/v1/enrollments` `{track:"banana"}` | bad enum | 400 |
| 9 | POST `/api/v1/enrollments` (while one active) | conflict | 409 `ACTIVE_EXISTS` |
| 10 | POST `/api/v1/enrollments` no token | unauth | 401 |
| 11 | GET `/api/v1/enrollments/me` (active) | happy | 200, derived phase/day/grace |
| 12 | GET `/api/v1/enrollments/me` no token | unauth | 401 |

*(Use separate fresh users for cases 2/4/5 since one active run per user.)*

## Round 3 — Check-ins & Rollover  (after Phase 3)

**HTTP cases**
| # | Call | Case | Expected |
|---|---|---|---|
| 1 | POST `/api/v1/checkins` `{task:"no_sugar",status:"done"}` (auth, active) | valid | 200 `{checkin,enrollment}` |
| 2 | POST `/api/v1/checkins` `{task:"no_sugar",status:"rest"}` | rest not user-sendable | 400 |
| 3 | POST `/api/v1/checkins` `{task:"workout",...}` while on No Sugar | task not in track | 400 |
| 4 | POST `/api/v1/checkins` `{task:"sleep",...}` | bad enum | 400 |
| 5 | POST `/api/v1/checkins` (fresh user, no active run) | none | 404 `NO_ACTIVE_ENROLLMENT` |
| 6 | POST `/api/v1/checkins` no token | unauth | 401 |
| 7 | (Phase 1 run) log `off` past the grace budget | elimination | 200 `enrollment.eliminated=true`, `cooldownUntil` set |
| 8 | POST `/api/v1/enrollments` right after elimination | cooldown | 403 `IN_COOLDOWN` |
| 9 | GET `/api/v1/checkins/me` | happy | 200, array |

**Unit tests (engine — not HTTP)**
- `phaseForDay`/`graceFor`/`phaseDayRange` boundaries (day 10 vs 11, phase 5 vs 6).
- `processEnrollment`: normal day advances; missed day auto-`off`; rest weekday → `rest` (no grace); 6th cheat in Phase 1 eliminates; **idempotency** (run twice for same date → no double count); **catch-up** (3 missed days processed in order).

## Round 4 — Leaderboard  (after Phase 4)

| # | Call | Case | Expected |
|---|---|---|---|
| 1 | GET `/api/v1/leaderboard?track=no_sugar` (auth) | happy | 200, sorted desc by standing |
| 2 | GET `/api/v1/leaderboard?track=all` | separate board | 200, only ALL runs |
| 3 | (seed data) verify order matches `standing` math | correctness | ranks correct |
| 4 | verify an eliminated run appears with `frozen:true` | frozen | present, greyed |
| 5 | GET `/api/v1/leaderboard?track=xyz` | bad track | 400 |
| 6 | GET `/api/v1/leaderboard?track=all&page=0` | bad page | 400 |
| 7 | GET `/api/v1/leaderboard?track=all&size=500` | over cap | 400 |
| 8 | GET `/api/v1/leaderboard?track=no_sugar` no token | unauth | 401 |

---

## Report template (`round_N_report.md`)
```
# Round N Report — <area>
Date · Target host · Status (PASSING/FAILING)
Executed: X · Passed: Y · Failed: Z

## Issues Discovered
- ...

## Test Cases
| # | Method | Endpoint | Case | Expected | Actual | Pass | Notes |

## Suggested Fixes
- <issue> → <fix + snippet>
```

## Definition of done (per phase)
A phase is **not complete** until its round's report shows all cases passing (and, for Phase 3, the engine unit tests pass). Only then move to the next phase — this is the exit check from `06-phase-wise-plan.md`.

## Future — Round 5: Security & Load (before any public/mobile launch, Phase 6)
Not part of core v1, but scheduled so it isn't forgotten: rate-limit checks on `/auth/login` + `/auth/register` (brute-force/spam), CORS origin enforcement, a basic load test on `/leaderboard` and `/checkins`, and auth-token expiry/refresh behavior.

---

*This completes the planning pack. Build order: `06-phase-wise-plan.md`, testing each phase against this doc.*
