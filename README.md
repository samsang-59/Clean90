# Execution Camp (working name)

A **90-day discipline competition**. Pick a challenge track — **No Sugar**, **No Junk**, **Workout**, **Deep Work**, or **ALL** (hardcore) — and try to survive **9 phases of 10 days** while ranked against everyone else running the same track.

Each phase shrinks your cheat-day allowance (5 → 4 → 3 → 2 → 1 → 0, and 0 from there on). Exceed the current phase's allowance and you're **eliminated** — restart from Phase 1, Day 0. A **global, per-track leaderboard** ranks players by their **best streak this run**, so consistency beats seniority: a disciplined newcomer can out-streak a sloppy veteran.

> Built plan-first. The complete design pack lives in [`docs/plans/`](docs/plans/) — nine documents taking the product from brainstorm to a locked, layer-by-layer backend design. The code is a transcription of that plan.

---

## The design pack

| Doc | Layer | Status |
|---|---|---|
| [01 — Brainstorm & Requirements](docs/plans/01-brainstorm.md) | What the product is; v1 vs v2 scope | LOCKED |
| [02 — Tech Stack](docs/plans/02-tech-stack.md) | Runtime, framework, language, validation, auth, testing | LOCKED |
| [03 — Data Model](docs/plans/03-data-model.md) | The 8 tables, constraints, indexes, day resolution, scoring | LOCKED |
| [04 — Router Layer](docs/plans/04-router-layer.md) | The 9-endpoint v1 HTTP surface | LOCKED |
| [05 — Validators](docs/plans/05-validators.md) | Zod boundary schemas per route | LOCKED |
| [06 — Controllers](docs/plans/06-controllers.md) | Orchestration + HTTP status mapping | LOCKED |
| [07 — Service Layer](docs/plans/07-services.md) | Business logic, transactions, scoring math, nightly sweep | LOCKED |
| [08 — Repository Layer](docs/plans/08-repository.md) | Every SQL query, per table | LOCKED |
| [09 — Implementation Plan](docs/plans/09-implementation-plan.md) | Phase-wise build sequence + exit tests | ACTIVE |

Request chain, top to bottom: **router → validator → controller → service → repository → database.**

---

## Stack

- **Backend:** Node + Express (ESM, plain JavaScript), **PostgreSQL** via raw `pg` with hand-written SQL (no query builder), `zod` validation at the boundary, JWT (`jsonwebtoken`) + `bcryptjs`, `node-cron` for the nightly rollover.
- **Frontend:** React + Vite + Tailwind — not built yet; Phase 7 builds it against the tested API.
- **Testing:** Jest + Supertest.
- **API:** versioned under `/api/v1`.

## Requirements

- **Node ≥ 20**
- **PostgreSQL ≥ 15**

## Setup

```bash
npm run install:all                  # root + server deps
cp .env.example server/.env          # then set DATABASE_URL and JWT_SECRET
createdb execution_camp              # or: psql -U postgres -c "CREATE DATABASE execution_camp;"
npm run db:migrate                   # create the 8 tables + indexes
npm run db:seed                      # standard_90 ruleset, 9 phase rules, 5 tracks
npm run dev                          # API on :5174
npm test                             # 39 tests
```

`npm run db:reset` drops, re-migrates and re-seeds — handy while iterating on
the DDL, and refused when `NODE_ENV=production`. **It destroys all data.**
`db:migrate` and `db:seed` are safe to re-run on their own: migrate reports
that the schema already exists and stops, and the seed is idempotent.

Check it came up:

```bash
curl http://localhost:5174/api/v1/health
# {"status":"ok","env":"development"}
```

---

## Build status

The backend is being **rebuilt on the Postgres design** (Docs 03–08), one vertical slice per phase. The earlier SQLite implementation was written against a different schema, a different scoring formula and a synchronous driver, so it is replaced rather than migrated — it is preserved unchanged on the [`legacy/sqlite`](../../tree/legacy/sqlite) branch as a reference archive.

Phases per [Doc 09](docs/plans/09-implementation-plan.md):

| Phase | Scope | Status |
|---|---|---|
| **P0** | Foundation — 8-table schema, seed, pure scoring math, pg pool, config, auth helpers, middleware | ✅ **done** |
| **P1** | Auth — register + login, JWT, `requireAuth` | ▶ **in progress** |
| **P2** | Tracks + Enrollment — rest-weekday expansion, atomic enrollment write | not started |
| **P3** | Check-ins — the resolution machine, day-status collapse, elimination | not started |
| **P4** | Dashboard + Leaderboard — one shared ranking implementation | not started |
| **P5** | Nightly no-show job — the scheduled sweep | not started |
| **P6** | Integration rounds + invariant hardening | not started |
| **P7** | Frontend — responsive React app against the tested API | not started |

Each of P1–P5 is a **vertical slice** (repository → service → controller → validator → route) that can be hit with Supertest before the next one starts.

### What exists today

```
server/
├─ db.js                    the shared pg pool
├─ index.js                 Express bootstrap + /health
├─ core/
│  ├─ config.js             every env var, read in one place
│  └─ auth.js               bcrypt (10 rounds) + JWT ({ user_id } only)
├─ middleware/
│  ├─ auth.js               requireAuth → req.userId
│  └─ error.js              404 + central error handler
├─ db/
│  ├─ schema.sql            8 tables, 5 named indexes, every CHECK
│  ├─ seed.sql              15 reference rows, idempotent
│  ├─ migrate.js            applies schema.sql in one transaction
│  └─ seed.js               applies seed.sql, verifies the row counts
├─ services/
│  └─ scoring.js            the four pure functions
└─ tests/                   39 tests
```

Empty and filled per phase: `repositories/`, `controllers/`, `validators/`,
`routes/`, `workers/`.

### The scoring math

Four pure functions — no database access, no async. The caller fetches, they
calculate. That keeps them unit-testable without a mock, and lets the
leaderboard score a whole field from **one** query instead of one per player.

| function | answers |
|---|---|
| `computeStreak` | current streak, best streak (= the score), and the first day that best was reached |
| `resolvePhase` | which phase a given day falls in, and that phase's cheat allowance |
| `countOffsInWindow` | how many `off` days fall inside a phase window |
| `rankPlayers` | leaderboard order — score, then fewer cheats, then who got there in fewer days |

`resolvePhase` walks phases cumulatively rather than assuming ten-day phases,
so the same code serves `standard_90` and any future variable-length ruleset.

---

## The API surface (v1)

| Resource | Method | Path | Auth |
|---|---|---|---|
| Auth | POST | `/api/v1/auth/register` | public |
| Auth | POST | `/api/v1/auth/login` | public |
| Tracks | GET | `/api/v1/tracks` | public |
| Tracks | GET | `/api/v1/tracks/:name` | public |
| Enrollments | POST | `/api/v1/enrollments` | protected |
| Enrollments | GET | `/api/v1/enrollments/me` | protected |
| Check-ins | POST | `/api/v1/checkins` | protected |
| Dashboard | GET | `/api/v1/dashboard` | protected |
| Leaderboard | GET | `/api/v1/leaderboard/:track` | protected |

---

## The invariant

**Cheat-day accounting per phase must never be wrong.** If the app ever eliminates someone still within their allowance, or lets someone past it, the whole game loses meaning. Every design decision in the pack — the `UNIQUE(enrollment_id, day_number)` constraint, the derive-everything stance, the all-or-nothing transactions, the nightly sweep — exists to protect it.

## Scope

v1 vs v2 is documented in [Doc 01](docs/plans/01-brainstorm.md). Deferred with clear upgrade paths: two-track pairs, premium + fixed-roster cohort contests, history/calendar view, other-player profiles, email verification + password reset, push notifications, per-user timezones, and a badge/designation system.
