# Execution Camp — 02 Models (data layer)

> Third planning doc: every table, column, type, constraint, index, and relationship — plus the values we deliberately **derive** instead of store. This is the foundation; routes, controllers, and schemas all assume these exact names. Lock this before any route is written.
>
> Depends on: `00-requirement-analysis.md`, `01-architecture-decisions.md` (both locked).

---

## 1. Conventions

- **Engine:** SQLite via `node:sqlite`. Three tables. No ORM.
- **`id`:** every table has `id INTEGER PRIMARY KEY AUTOINCREMENT`.
- **Timestamps:** `created_at` etc. stored as TEXT via `datetime('now')` (UTC) — fine for audit ordering.
- **Calendar dates** (`start_date`, check-in `date`, `cooldown_until`, …) stored as TEXT `'YYYY-MM-DD'`, **computed in Node in the server timezone (Asia/Kolkata)** — *not* via SQLite's `datetime('now')`, which is UTC. ⚠️ This matters: all day-boundary/elimination/cooldown math uses the server-TZ date computed in the app layer, so a check-in near midnight lands on the correct local day.
- **Enums** are enforced in app code (zod) and documented here; SQLite doesn't have native enums.
- **FKs** are enforced (`PRAGMA foreign_keys = ON`), all with `ON DELETE CASCADE`.

### Enumerated values (single source of truth)

| Enum | Values |
|---|---|
| **TRACK** (an enrollment's choice) | `no_sugar` · `no_junk` · `workout` · `all` |
| **TASK** (an atomic daily task) | `no_sugar` · `no_junk` · `workout` |
| **ENROLLMENT_STATUS** | `active` · `eliminated` · `completed` |
| **CHECKIN_STATUS** | `done` · `off` · `rest` (`rest` = workout task on a rest day; neutral) |
| **ROUTINE_MODE** | `guided` · `own` (or `NULL` when not a workout task) |
| **WEEKDAY** (rest_days) | `sun` · `mon` · `tue` · `wed` · `thu` · `fri` · `sat` |
| **CHECKIN_SOURCE** | `user` · `auto` (auto = rollover auto-off) |

**Track → tasks mapping** (used everywhere): `tasksForTrack(track)` = for `all` → all three tasks; for any single track → just `[that track]`. So a single-track run has one task; an `all` run has three.

---

## 2. Table: `users`

One row per account.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | INTEGER | PK, AUTOINCREMENT | |
| `email` | TEXT | NOT NULL, **UNIQUE** | login identity; store lowercased |
| `password_hash` | TEXT | NOT NULL | bcrypt hash; **never** returned in any response |
| `display_name` | TEXT | NOT NULL | shown on the leaderboard |
| `created_at` | TEXT | NOT NULL, DEFAULT `datetime('now')` | |

**Indexes:** `UNIQUE(email)`.
**Relationships:** `users (1) → (many) enrollments` (cascade).

---

## 3. Table: `enrollments`

One row per **run** (attempt). A user accumulates a history of runs over time (each elimination + restart makes a new row), but **only one may be `active` at a time** (enforced below).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | INTEGER | PK, AUTOINCREMENT | |
| `user_id` | INTEGER | NOT NULL, FK → users(id) ON DELETE CASCADE | owner |
| `track` | TEXT | NOT NULL | one of TRACK |
| `status` | TEXT | NOT NULL, DEFAULT `'active'` | one of ENROLLMENT_STATUS |
| `routine_mode` | TEXT | NULL | `guided`/`own` for the workout task (Workout track, or ALL's workout sub-task); `NULL` for pure food tracks |
| `rest_days` | TEXT | NULL | comma-separated WEEKDAYs the workout task is excused (e.g. `'sun'`, `'sat,sun'`); **max 2**; `NULL`/empty for food tracks or none. On these weekdays a missing workout is `rest`, not `off` |
| `start_date` | TEXT | NOT NULL | `'YYYY-MM-DD'`, server-TZ date the run began |
| `current_day` | INTEGER | NOT NULL, DEFAULT 1 | 1–90; **authoritative progress counter**, advanced by rollover; freezes on elimination |
| `current_streak` | INTEGER | NOT NULL, DEFAULT 0 | consecutive fully-compliant days ending today (maintained counter; cache of a derivable value) |
| `last_rollover_date` | TEXT | NULL | `'YYYY-MM-DD'` last date processed — **idempotency guard** so rollover never double-counts |
| `eliminated_at` | TEXT | NULL | server-TZ date of elimination |
| `cooldown_until` | TEXT | NULL | `eliminated_at + 14 days`; user may re-enroll on/after this date |
| `completed_at` | TEXT | NULL | server-TZ date the run hit day 90 |
| `created_at` | TEXT | NOT NULL, DEFAULT `datetime('now')` | |

**Indexes:**
- **`UNIQUE(user_id) WHERE status = 'active'`** — a partial unique index (SQLite supports these). This is the DB-level guarantee of "one active enrollment at a time" — a second active insert fails.
- `INDEX(track, status)` — powers the per-track leaderboards.
- `INDEX(user_id)` — a user's run history.

**Not stored — derived on demand** (see §5): `current_phase`, per-task `grace_used`, `compliant_days`, `days_elapsed`, `compliance_rate`, `standing`.

**Relationships:** `enrollments (1) → (many) checkins` (cascade).

---

## 4. Table: `checkins`

One row per **(enrollment, day, task)**. A single-track run writes one row per day; an `all` run writes up to three (one per task).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | INTEGER | PK, AUTOINCREMENT | |
| `enrollment_id` | INTEGER | NOT NULL, FK → enrollments(id) ON DELETE CASCADE | owner run |
| `day_number` | INTEGER | NOT NULL | 1–90; which day of the run this is |
| `date` | TEXT | NOT NULL | `'YYYY-MM-DD'` server-TZ calendar date of the day |
| `task` | TEXT | NOT NULL | one of TASK (for a single-track run = the track; for `all` = one of the three) |
| `status` | TEXT | NOT NULL | one of CHECKIN_STATUS (`done`/`off`) |
| `source` | TEXT | NOT NULL, DEFAULT `'user'` | `user` (submitted) or `auto` (rollover auto-off) |
| `note` | TEXT | NULL | optional user note |
| `proof_url` | TEXT | NULL | **reserved for future proof upload**; always `NULL` in v1 |
| `created_at` | TEXT | NOT NULL, DEFAULT `datetime('now')` | |

**Indexes:**
- **`UNIQUE(enrollment_id, day_number, task)`** — at most one check-in per task per day; makes submit an upsert and prevents double logging.
- `INDEX(enrollment_id)` — history + all per-run aggregations.

---

## 5. Derived values (computed, never stored as source of truth)

Per the architecture rule "derived values are never set by clients," these are computed by the engine/services from the columns above:

| Derived value | How it's computed |
|---|---|
| **`current_phase`** | `phaseForDay(current_day)` from `engine/phases.js` (day 1–10 → phase 1, …). |
| **`grace_used(task)`** | count of `checkins` for this enrollment where `status='off'`, `task=task`, and `day_number` falls in the current phase's day-range (`(phase-1)*10+1 … phase*10`), up to `current_day`. **`rest` never counts** (it's not `off`), so rest days never eat grace. |
| **`grace_budget`** | `graceFor(current_phase)` (5→0 table). Elimination when `grace_used(task) > grace_budget` for **any** task of the run. |
| **`isRestDay(date)`** | true if the date's weekday ∈ `rest_days` (workout task only). On such days the workout task is **not expected**. |
| **`compliant_days`** | number of days in the run that are **fully compliant** — every **expected** task that day is `done`. The workout task is not expected on a rest day, so a rest day doesn't hurt (the run's other expected tasks still must be `done`). |
| **`days_elapsed`** | `current_day` (days counted so far in the run). |
| **`compliance_rate`** | `compliant_days / days_elapsed × 100`. |
| **`standing`** (leaderboard) | `compliance_rate × 1.0 + current_phase × 8 + current_streak × 1.5` (weights from `00 §9`, tunable). |
| **A "compliant day"** | every **expected** task that day is `done` (a `rest` workout is excused, not required). Single track: the one task `done` (or `rest` for a workout rest day). `all`: all three done, but workout may be `rest` on a rest day. Drives `compliant_days` and `current_streak` (a rest day does **not** break the streak). |

Storing only the raw facts (check-ins + a couple of progress counters) and deriving the rest keeps the data honest and impossible for a client to fake.

---

## 6. Relationships (at a glance)

```
users ──1:N──> enrollments ──1:N──> checkins
  │                │                    │
  │                │  (one row per      │  (one row per
  │                │   attempt; one     │   enrollment × day × task)
  │                │   active max)      │
  └ cascade delete ┘  cascade delete ───┘
```

- Delete a user → their enrollments → their check-ins all cascade away.
- No config tables: TRACK/TASK metadata and the grace-budget/phase math live in **code** (`engine/phases.js`, `lib/constants.js`), per `01 §1`.

---

## 7. Seeds

No user-specific seed data (unlike JobPilot). Accounts and runs are created through the API. A small **dev-only** seed script (create a demo user + a run with some check-ins) may be added later purely to make manual testing easier — not part of the schema.

---

## 8. Notes carried to the next docs

- `03-controllers.md` will use `tasksForTrack`, `grace_used`, and the elimination/rollover rules exactly as defined here.
- The **partial unique index** on active enrollments means the "enroll" controller can rely on the DB to reject a second active run (belt *and* suspenders with an explicit check for a friendly error).
- The `date`-in-server-TZ rule (§1) is a real correctness detail — the rollover and check-in controllers must compute "today" in Asia/Kolkata, never trust `datetime('now')` for calendar dates.

## 9. Scale notes (v1 is fine; here's the growth path)
- **Index coverage:** leaderboard filters by `track` → served by `INDEX(track, status)`; "my active run" → the partial active index; rollover's "all active runs" → also the partial index (SQLite/Postgres can use a `WHERE status='active'` partial index for that scan). No hot query does a full table scan.
- **Leaderboard is compute-on-read** (recompute each run's standing from its check-ins on load). Fine for hundreds–thousands of runs. **Growth path:** add a denormalized `standing`/`compliant_days` column updated at check-in + rollover, so the board is a simple `ORDER BY standing` — no recompute. (Deliberately deferred; the derived-from-truth version is simpler and correct first.)
- **`checkins` growth is bounded per run** (≤90 rows single-track, ≤270 for ALL), and every aggregation is by `enrollment_id` (indexed).
- **Portability:** the schema uses only standard types + a partial unique index + TEXT `'YYYY-MM-DD'` dates — all of which **port cleanly to Postgres** when multi-user scale needs it (`01 §6`).

---

*Next doc: `03-controllers.md` — every backend function as Input → Output → Work (auth, enrollment, check-in, rollover, leaderboard), built on these tables.*
