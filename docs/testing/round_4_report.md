# Round 4 Report — Scoring & Leaderboard (Phase 4)

**Date:** 2026-07-28
**Target host:** http://localhost:5200 (local backend, Phase 4)
**Status:** ✅ PASSING
**Executed:** 14 (8 HTTP + 6 scoring unit) · **Passed:** 14 · **Failed:** 0

> Run against the Phase 4 server (`services/scoring.js`, `routes/leaderboard.js`, plus `routes/enrollments.js` now filling `complianceRate`/`standing` via the scoring service). The board is **compute-on-read**: each run's standing is derived from its check-ins on every request. Leaderboard cases use directly-seeded runs (with known check-in histories) so the expected standings are exact; a throwaway `DB_FILE` kept the dev database untouched. A Round 3 regression pass (engine 6/6, check-in HTTP 5/5) confirmed the shared `enrollmentState` change didn't break Phase 3.

## Issues Discovered

None. Standings matched the worked examples in `00-requirement-analysis §9` to the decimal, and every leaderboard case matched `09-api-testing-plan.md` Round 4.

## Scoring Unit Tests — `services/scoring.js` (spec worked-examples, 00-req §9)

| Case | Run | Formula | Expected | Actual | Pass |
|---|---|---|---|---|---|
| Veteran | day 50, phase 5, 100%, streak 50 | 100×1 + 5×8 + 50×1.5 | 215 | 215 | ✅ |
| — compliantDays | 50 done of 50 | — | 50 | 50 | ✅ |
| — complianceRate | 50/50 | — | 100 | 100 | ✅ |
| Newcomer | day 5, phase 1, 100%, streak 5 | 100 + 8 + 7.5 | 115.5 | 115.5 | ✅ |
| Veteran + 1 cheat | day 50, 49/50, streak 0 | 98 + 40 + 0 | 138 | 138 | ✅ |
| — complianceRate | 49/50 | — | 98 | 98 | ✅ |

## HTTP Test Cases — `GET /api/v1/leaderboard`

Seeded No Sugar board: **Veteran** 215 (active), **ExUser** 124 (eliminated → frozen), **Newcomer** 115.5 (active); plus one ALL run (**Arjun**, 123).

| # | Method | Endpoint | Case | Expected | Actual | Pass | Notes |
|---|---|---|---|---|---|---|---|
| 1 | GET | /leaderboard?track=no_sugar | sorted desc | 200 | 200 | ✅ | standings `[215, 124, 115.5]` in order |
| 2 | GET | /leaderboard?track=all | separate board | 200 | 200 | ✅ | only the ALL run (Arjun); no food runs leak in |
| 3 | GET | /leaderboard?track=no_sugar | ranks & names | correct | correct | ✅ | rank 1 Veteran … rank 3 Newcomer; absolute `rank` attached |
| 4 | GET | /leaderboard?track=no_sugar | eliminated run frozen | present, `frozen:true` | present | ✅ | ExUser row: `status:"eliminated"`, `frozen:true` |
| 5 | GET | /leaderboard?track=xyz | bad track | 400 | 400 | ✅ | zod TRACK enum |
| 6 | GET | /leaderboard?track=all&page=0 | bad page | 400 | 400 | ✅ | `page` min 1 |
| 7 | GET | /leaderboard?track=all&size=500 | over cap | 400 | 400 | ✅ | `size` max 100 |
| 8 | GET | /leaderboard?track=no_sugar | no token | 401 | 401 | ✅ | requireAuth (`NO_TOKEN`) |

## Observations (behaviour confirmed)

- **Standings match the spec math exactly** — `standing = compliance% ×1 + phase ×8 + streak ×1.5`, with the same `dayIsCompliant` that drives elimination, so scoring and the engine can never disagree on what a "clean day" is.
- **Separate board per track** — a `no_sugar` request never includes ALL runs, and vice-versa (`WHERE track = ?`).
- **Eliminated runs are frozen, not hidden** — they appear with `frozen:true` and a stable standing (their check-ins have stopped), so active users climb past them — exactly the "slide down" behaviour from `00 §8/§9`.
- **Ranks are absolute across pages** — `rank = (page-1)*size + index + 1`.
- **Dashboard now scored** — `GET /enrollments/me` and the check-in response return real `complianceRate` / `standing` (e.g. a day-1 clean No Sugar run = 100 and 109.5), replacing the Phase-2 `null` placeholders — same numbers the leaderboard computes for that run.

## Suggested Fixes

None required for Round 4. (Growth path, per `02-models §9` / `03-controllers §8`: if the board gets large, denormalize a `standing` column updated at check-in + rollover and `ORDER BY standing` instead of recomputing per run. Deliberately deferred — the derived-from-truth version is simpler and correct first.)

## Definition of Done

Round 4 report shows **all HTTP cases and scoring unit tests passing** → Phase 4 exit check met. The backend is now feature-complete for v1 (auth, tracks, enrollment, check-ins, rollover, scoring, leaderboard). Cleared to begin **Phase 5 — Frontend (React)**.
