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
Backend is built and **API-tested in rounds before the frontend starts** (see [`docs/plans/06-phase-wise-plan.md`](docs/plans/06-phase-wise-plan.md)):

| Phase | What | Status |
|---|---|---|
| 1 | Scaffold + DB + Auth | ✅ done — [Round 1 report](docs/testing/round_1_report.md) 12/12 |
| 2 | Tracks + Enrollment | 🚧 built — Round 2 pending |
| 3 | Check-ins + Rollover engine + Scheduler | ⏳ |
| 4 | Scoring + Leaderboard | ⏳ |
| 5 | Frontend (React) | ⏳ |
| 6 | Deploy + Mobile (optional) | ⏳ |

## Project structure
See [`docs/plans/07-project-structure.md`](docs/plans/07-project-structure.md). In short: `server/` (Express API), `web/` (React app), `docs/plans/` (the full plan pack).

## Scope
v1 vs future is documented in [`docs/plans/SCOPE-v1-vs-future.md`](docs/plans/SCOPE-v1-vs-future.md). Deferred (with clear upgrade paths): weekend contest, proof upload, cohorts, extra tracks, multiple durations, Postgres, rate limiting, mobile wrapper.
