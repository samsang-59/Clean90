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

- **Backend:** Node + Express (ESM, plain JavaScript), **PostgreSQL** via raw `pg` with hand-written SQL (no query builder), `zod` validation at the boundary, JWT (`jsonwebtoken`) + `bcrypt`, `node-cron` for the nightly rollover.
- **Frontend:** React + Vite + Tailwind (built last, against the tested API).
- **Testing:** Jest + Supertest.
- **API:** versioned under `/api/v1`.

## Requirements

- **Node ≥ 20**
- **PostgreSQL ≥ 15**

## Setup

```bash
npm run install:all          # root + server + web deps
cp .env.example .env         # set DATABASE_URL and JWT_SECRET
npm run db:migrate           # create the schema
npm run db:seed              # seed the standard_90 ruleset + 5 tracks
npm run dev                  # backend :5174, frontend :5173
```

---

## Build status

The backend is being **rebuilt on the Postgres design** (Docs 03–08). The earlier SQLite implementation is superseded: it was written against a different schema, a different scoring formula, and a synchronous driver, so it is being replaced rather than migrated.

Phases per [Doc 09](docs/plans/09-implementation-plan.md):

| Phase | Scope | Status |
|---|---|---|
| **P0** | Foundation — `db.js`, config, auth helpers, middleware, `schema.sql`, `seed.sql`, pure `scoring.js` | not started |
| **P1** | Auth — register + login, JWT, `requireAuth` | not started |
| **P2** | Tracks + Enrollment — rest-weekday expansion, atomic enrollment write | not started |
| **P3** | Check-ins — the resolution machine, day-status collapse, elimination | not started |
| **P4** | Dashboard + Leaderboard — one shared ranking implementation | not started |
| **P5** | Nightly no-show job — the scheduled sweep | not started |
| **P6** | Integration rounds + invariant hardening | not started |
| **P7** | Frontend — responsive React app against the tested API | not started |

Each of P1–P5 is a **vertical slice** (repository → service → controller → validator → route) that can be hit with Supertest before the next one starts.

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
