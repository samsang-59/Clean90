# Execution Camp — Doc 08: Repository Layer (Data Access)

*Status: LOCKED (2026-09-16). The last backend layer — the only code that talks to the database. Every DB read/write the services (Doc 07) call becomes a concrete, parameterized SQL query against the Doc 03 schema. This layer does **only** data access: no business logic (service, Doc 07), no HTTP shaping (controller, Doc 06), no validation (Doc 05).*

---

## What the repository layer is

The services (Doc 07) never touch the database directly. They call named functions like `findUserByEmail` or `insertEnrollmentWithRestDays`; the **repository** is where each of those names becomes a real SQL query. It is the single seam between "our code" and "the database" — nothing above it writes SQL, nothing below it is anything but Postgres.

Full request chain, top to bottom: **router → validator → controller → service → repository → database.**

---

## Cross-cutting decisions (bind the whole layer)

### 1. Raw `pg` + hand-written SQL — no query builder

The layer uses the `pg` driver directly, with SQL written by hand. A query builder (Knex/Prisma) was rejected: it hides the SQL, which fights this project's own-every-layer stance and obscures the exact query being run. Raw SQL keeps the data access explicit and reviewable.

### 2. Repositories grouped by TABLE, not by service

Files: `user.repo`, `enrollment.repo`, `checkin.repo`, `track.repo`, `ruleset.repo`, `leaderboard.repo`.

A repo function lives with the **table it touches**, not the service that calls it. Consequences:
- `auth.service` touches only the `user` table → its queries live in `user.repo`.
- `dashboard.service` and `leaderboard.service` own **no** table — they only read enrollment + check-in data — so they get no repo of their own; they reuse `enrollment.repo` and `checkin.repo`.
- `scoring.service` is pure math → **no repo at all.**
- `rest_day` rides with `enrollment.repo` and `all_task_detail` rides with `checkin.repo`, because each is always written together with its parent in one transaction.

One service may call several repos (e.g. `checkin.service` calls both `checkin.repo` and `enrollment.repo`). That is normal and expected.

### 3. `db.js` — the shared pool (boilerplate, not design)

A standard `pg` `Pool` is created and exported from `db.js`. Every repo imports the shared `pool` for single queries, and checks out a `client` from it (`pool.connect()`) for transactions. This is boilerplate — no design decision — noted here only for completeness.

### 4. Every user-supplied value is a `$n` placeholder (SQL-injection safety)

Values that come from users are **never** concatenated into the SQL text — they are passed as `$1, $2, …` placeholders with a separate values array, so `pg` treats them as pure data, never as commands. Only fixed constants the code itself controls (e.g. `status = 'active'`) may appear as literals in the SQL. `COUNT` results arrive as strings and are wrapped in `Number(...)`.

### 5. Return conventions

- Single-row reads return `result.rows[0] || null` (found row, or `null`).
- Multi-row reads return `result.rows` (the array; empty `[]` is a valid answer).
- Writes return only what the caller uses (`RETURNING id`/`RETURNING *` when the id or row is needed next; nothing otherwise). **Never return `password_hash`.**

### 6. Transaction composition — the check-in + elimination flip (Option A)

Doc 07 requires the check-in insert **and** the possible elimination status-flip to be **one atomic transaction**. This must be atomic because elimination `status` is a *stored* column, and the nightly job only resolves days with no check-in row — so a lost flip on a day that already has a check-in would **not** self-heal (the player would wrongly stay `active` forever).

**Decision: Option A — the service owns the transaction and passes a shared `client` to both repo functions.** The `checkin.service` opens `BEGIN`, hands the same `client` to the check-in write and (if eliminated) to `updateEnrollmentStatus`, then `COMMIT`s. Each repo function accepts an optional client and falls back to the pool when none is given: `function fn(args, db = pool)`. Rejected Option B (folding the enrollment `UPDATE` inside the check-in repo function) because it would make `checkin.repo` silently write to the `enrollment` table — hidden cross-table coupling that breaks the repo-per-table rule.

**Consequence:** repo functions used inside a service-owned transaction do **not** run their own `BEGIN`/`COMMIT` — the box-holder (the service) opens and seals it; the repo just runs its queries on the passed `client`. The *enrollment-create* transaction stays self-contained (nothing else joins it), so it keeps holding its own transaction internally.

---

## The queries, repo by repo

### `user.repo` (table: `user`)

```js
// login: fetch by email (case-insensitive — matches the lower(email) unique index)
findUserByEmail(email):
  SELECT * FROM "user" WHERE lower(email) = lower($1)
  → rows[0] || null

// register: create the account, hand back id + summary fields (never password_hash)
insertUser({ email, username, password_hash, display_name }):
  INSERT INTO "user" (email, username, password_hash, display_name)
  VALUES ($1, $2, $3, $4)
  RETURNING id, email, username, display_name
  → rows[0]
```
*(`"user"` is double-quoted — reserved word in Postgres.)*

### `enrollment.repo` (tables: `enrollment`, `rest_day`)

```js
// the /me read + every check-in's starting point
getActiveEnrollment(userId):
  SELECT * FROM enrollment WHERE user_id = $1 AND status = 'active'
  → rows[0] || null

// dashboard branches on the latest run's status (active/completed/eliminated/none)
getMostRecentEnrollment(userId):
  SELECT * FROM enrollment WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1
  → rows[0] || null

// feeds attempt_number = priorAttempts + 1
countPriorAttempts(userId, trackId):
  SELECT COUNT(*) FROM enrollment WHERE user_id = $1 AND track_id = $2
  → Number(rows[0].count)

// checkin service asks "is today a scheduled rest day for the task?"
getRestDaysForEnrollment(enrollmentId):
  SELECT * FROM rest_day WHERE enrollment_id = $1
  → rows

// the elimination/completion flip (accepts optional client for the shared transaction — Option A)
updateEnrollmentStatus(enrollmentId, status, db = pool):
  UPDATE enrollment SET status = $1 WHERE id = $2
  (no RETURNING)

// TRANSACTION: enrollment row + all rest_day rows, all-or-nothing (self-contained)
insertEnrollmentWithRestDays(enrollment, restDays):
  BEGIN
    INSERT INTO enrollment (user_id, track_id, ruleset_id, attempt_number, start_date, status)
    VALUES ($1, $2, $3, $4, $5, $6) RETURNING *        → newEnrollment
    for each rest in restDays:
      INSERT INTO rest_day (enrollment_id, task, day_number) VALUES ($1, $2, $3)
      -- $1 = newEnrollment.id
  COMMIT   (any failure → ROLLBACK; finally → client.release())
  → newEnrollment
```

### `checkin.repo` (tables: `checkin`, `all_task_detail`)

```js
// streak/cheat math walks these in day order
getCheckinsForEnrollment(enrollmentId):
  SELECT * FROM checkin WHERE enrollment_id = $1 ORDER BY day_number ASC
  → rows

// "already checked in today?" pre-check
getCheckinByDay(enrollmentId, dayNumber):
  SELECT * FROM checkin WHERE enrollment_id = $1 AND day_number = $2
  → rows[0] || null

// single-track write (one row — atomic on its own; accepts optional client for Option A)
insertCheckin({ enrollment_id, day_number, status, source }, db = pool):
  INSERT INTO checkin (enrollment_id, day_number, status, source) VALUES ($1, $2, $3, $4)
  (no RETURNING)

// ALL write: checkin (parent) + 4 all_task_detail (children), atomic
insertCheckinWithDetails(checkin, taskDetails, db = pool):
  INSERT INTO checkin (enrollment_id, day_number, status, source)
  VALUES ($1, $2, $3, $4) RETURNING id                 → newCheckin
  for each detail in taskDetails:
    INSERT INTO all_task_detail (checkin_id, task, status) VALUES ($1, $2, $3)
    -- $1 = newCheckin.id
```
*(Under Option A the check-in write runs on the service-owned transaction; the parent→children link uses the returned `checkin.id`.)*

### `track.repo` (table: `track`)

```js
listTracks():
  SELECT * FROM track ORDER BY id            → rows        (no values array — no $n)
getTrack(name):
  SELECT * FROM track WHERE name = $1         → rows[0] || null
```

### `ruleset.repo` (tables: `ruleset`, `phase_rule`)

```js
// enrollment pins ruleset_id at start (looked up once, by name)
getRulesetByName(name):
  SELECT * FROM ruleset WHERE name = $1        → rows[0] || null

// resolvePhase walks these cumulatively — must be in phase order
getPhaseRules(rulesetId):
  SELECT * FROM phase_rule WHERE ruleset_id = $1 ORDER BY phase_number
  → rows
```
*(After enrollment start, the `ruleset_id` is read straight off the enrollment row — `getRulesetByName` is a one-time, start-of-run lookup.)*

### `leaderboard.repo` (reads: `enrollment` + `user` + `checkin`)

```js
// the batched query behind assembleRankedTrack — one query, all active players + their check-ins
getActivePlayersInTrackWithCheckins(trackId):
  SELECT
    e.id            AS enrollment_id,
    e.user_id       AS user_id,
    u.display_name  AS display_name,
    c.day_number    AS day_number,
    c.status        AS status
  FROM enrollment e
  JOIN "user" u        ON u.id = e.user_id
  LEFT JOIN checkin c  ON c.enrollment_id = e.id
  WHERE e.track_id = $1 AND e.status = 'active'
  ORDER BY e.id, c.day_number
  → rows   (flat: one row per check-in; the service groups by enrollment_id, then scores)
```

**Why the joins are what they are:**
- **`JOIN "user"`** (inner) — every enrollment always has a user; attaches `display_name`.
- **`LEFT JOIN checkin`** — a brand-new active player has zero check-ins; a plain join would drop them from the board, so `LEFT JOIN` keeps them (check-in columns come back `null`, scoring reads them as streak 0).
- One batched query (not per-player) avoids the N+1 problem — the whole field is fetched once, then the pure scoring functions loop in memory.
- Takes `trackId`: the leaderboard service resolves the route's track *name* → id via `track.repo.getTrack` first, then passes the id here.

---

## The two transaction shapes (reference)

**Self-contained (enrollment create):** the repo function holds its own box.
```
client = pool.connect()
try { BEGIN → inserts → COMMIT } catch { ROLLBACK; throw } finally { client.release() }
```

**Service-owned / shared (check-in + elimination flip — Option A):** the service holds the box; repo functions run on the passed `client` and do not open their own.
```
// checkin.service
client = pool.connect()
try {
  BEGIN
  insertCheckin(data, client)                       // or insertCheckinWithDetails(...)
  if (eliminated) updateEnrollmentStatus(id, 'eliminated', client)
  COMMIT
} catch { ROLLBACK; throw } finally { client.release() }
```

---

## Resolved this layer

- **`phase_rule.rest_cap`** — KEPT (decided 2026-09-15): unused by v1's weekday-count rest model, retained for Model B / future rulesets.
- **Check-in + elimination atomicity** — Option A (service owns the transaction, shared `client`).

## Still open (schema-cleanup / future)

- Apply the Doc 07 schema amendment: `track` gains a `description TEXT` column (seeded for all 5). Track reads return `{ name, allows_rest, description }`.
- Badge/designation system — derive-only, likely v2 (Doc 07).
- Worldwide timezone (per-user `timezone` column) — v2 (Doc 07).

---

## Next

The backend **design** is complete (Docs 01–08). What follows is **implementation**: write the actual layer code from these docs (starting `db.js` → schema DDL/seed → repositories → services → controllers/validators → router → the nightly job), wire it up, and test with Jest + Supertest — then the fully-responsive v1 frontend (per the saved design handoff), backend fully before frontend as agreed.
