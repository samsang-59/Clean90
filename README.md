# Execution Camp (working name)

A **90-day discipline-transformation platform**. Pick a challenge track — **No Sugar**, **No Junk**, **Workout**, or **ALL** (hardcore) — and work through **9 escalating phases of 10 days**. Each phase shrinks your "grace budget" (allowed off-days) from 5 down to 0; slip past it and you're **eliminated** with a 14-day cooldown. A **global, per-track leaderboard** ranks everyone by a live "current-run standing," turning a private grind into public accountability.

> Built the disciplined way: **planned fully before coding.** The complete planning pack lives in [`docs/plans/`](docs/plans/) — requirement analysis, architecture decisions, data model, controllers (Input→Output→Work), routes, schemas, the phase-wise build plan, and the round-based API test plan. The code is a transcription of that plan.

## Stack
- **Backend:** Node + Express, SQLite (built-in `node:sqlite`), JWT auth (`jsonwebtoken` + `bcryptjs`), `node-cron` for the daily rollover, `zod` validation.
- **Frontend:** React + Vite + Tailwind (Phase 5).
- **API:** versioned under `/api/v1`.

## Requirements
- **Node ≥ 22.5** (for built-in `node:sqlite`).

## Setup
```bash
npm run install:all          # root + server + web deps
cp .env.example .env         # then set JWT_SECRET
npm run dev                  # backend :5174, frontend :5173
```

## How it's built (phases)
Backend is built and **API-tested in rounds before the frontend starts** (see [`docs/plans/06-phase-wise-plan.md`](docs/plans/06-phase-wise-plan.md)). Legend: ✅ built + test-round passing · 🚧 built, test round pending · ⏳ stub only (file exists, logic not written yet).

### Phase 1 — Scaffold + DB + Auth — ✅ done ([Round 1 report](docs/testing/round_1_report.md), 12/12)
| File | Role |
|---|---|
| [`server/index.js`](server/index.js) | Express bootstrap: middleware, router mounts, `/api/v1/health`, error handler, `app.listen` |
| [`server/db.js`](server/db.js) | Opens SQLite (WAL + FK on), creates `users` table |
| [`server/core/config.js`](server/core/config.js) | Typed env config |
| [`server/core/auth.js`](server/core/auth.js) | `hashPassword`, `verifyPassword`, `signToken`, `verifyToken` |
| [`server/middleware/auth.js`](server/middleware/auth.js) | `requireAuth` — verifies the JWT, sets `req.user` |
| [`server/middleware/error.js`](server/middleware/error.js) | Central error handler → uniform `{error, code}` JSON |
| [`server/routes/auth.js`](server/routes/auth.js) | `register`, `login`, `me` |

### Phase 2 — Tracks + Enrollment — ✅ done ([Round 2 report](docs/testing/round_2_report.md), 12/12)
| File | Role |
|---|---|
| [`server/engine/phases.js`](server/engine/phases.js) | Pure phase/grace math: `phaseForDay`, `graceFor`, `phaseDayRange`, `tasksForTrack` |
| [`server/routes/tracks.js`](server/routes/tracks.js) | `listTracks` — the 4 track options + phase/grace config |
| [`server/routes/enrollments.js`](server/routes/enrollments.js) | `enroll` (track/routineMode/restDays validation, cooldown + active-run checks) + `getMyEnrollment` (derived state) |
| `server/db.js` *(extended)* | Adds `enrollments` + `checkins` tables, incl. the partial-unique "one active run" index |

### Phase 3 — Check-ins + Rollover engine + Scheduler — ✅ done ([Round 3 report](docs/testing/round_3_report.md), 35/35: 9 HTTP + 26 engine)
| File | Role |
|---|---|
| [`server/routes/checkins.js`](server/routes/checkins.js) | `submitCheckin` (upsert + per-task grace + elimination), `getCheckins` |
| [`server/services/rollover.js`](server/services/rollover.js) | `runRollover` / `processEnrollment` — the nightly state machine (auto-off/rest, per-task elimination, streak, completion, idempotent + catch-up) |
| [`server/workers/scheduler.js`](server/workers/scheduler.js) | `node-cron` job → `runRollover` |
| `server/core/time.js` *(extended)* | `dayNumber`, `isRestDay`, `dayIsCompliant` — the daily-loop helpers |

### Phase 4 — Scoring + Leaderboard — ✅ done ([Round 4 report](docs/testing/round_4_report.md), 14/14: 8 HTTP + 6 scoring unit)
| File | Role |
|---|---|
| [`server/services/scoring.js`](server/services/scoring.js) | `standingForRun`, `complianceRate`, `compliantDays` — current-run standing (compliance% ×1 + phase ×8 + streak ×1.5) |
| [`server/routes/leaderboard.js`](server/routes/leaderboard.js) | `getLeaderboard` — per-track ranking, compute-on-read, eliminated runs frozen |
| `server/routes/enrollments.js` *(extended)* | `enrollmentState` now fills `complianceRate` + `standing` via `scoring.js` |

### Phase 5 — Frontend (React) — ⏳ stub only
| File | Role (planned) |
|---|---|
| `web/src/main.jsx`, `App.jsx`, `index.css` | Mount, router + guards, theme |
| `web/src/lib/{api,constants,utils}.js` | API client, constants, helpers |
| `web/src/context/AuthContext.jsx` | JWT + current user |
| `web/src/pages/{Login,Register,Enroll,Dashboard,Leaderboard}.jsx` | The 5 pages |
| `web/src/components/{Nav,PhaseProgress,CheckInWidget,LeaderboardTable}.jsx` + `components/ui/*` | Shared components + UI primitives |

### Phase 6 — Deploy + Mobile (optional, post-web) — ⏳ not started
No files yet — see [`01-architecture-decisions.md §5`](docs/plans/01-architecture-decisions.md).

## Project structure
See [`docs/plans/07-project-structure.md`](docs/plans/07-project-structure.md). In short: `server/` (Express API), `web/` (React app), `docs/plans/` (the full plan pack).

## Scope
v1 vs future is documented in [`docs/plans/SCOPE-v1-vs-future.md`](docs/plans/SCOPE-v1-vs-future.md). Deferred (with clear upgrade paths): weekend contest, proof upload, cohorts, extra tracks, multiple durations, Postgres, rate limiting, mobile wrapper.
