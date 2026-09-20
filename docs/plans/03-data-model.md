# Execution Camp — Doc 03: Data Model (Schema)

*Status: LOCKED (2026-09-08). Core entities, relationships, game-mechanics, and scoring are all decided. All three previously-open items are now closed (see Resolved section).*

*Update (2026-09-13): all tables finalized at the column level. `phase_rule` split into a parent `ruleset` + child `phase_rule`; `enrollment` points to its `ruleset` and no longer stores phase/day (derived); missed-day resolution rule closed. See "Rule config", "Game-state tables", and "Day resolution" sections.*

*Amendment (2026-09-13, backend design phase — validator design): (1) `user` gains an `email` column, now the **sole login identity**; `username` is redefined as an **optional, NON-unique real name** (its unique index is dropped). (2) The rest cap changed from "≤ `rest_cap` per phase per task" to **"≤ 3 rest weekdays per action task"** — users pick weekdays and the service expands them to `day_number` rows. See the amended `user` table and the `rest_day` amendment note below. Open item flagged inline: the fate of the per-phase `phase_rule.rest_cap` column under the new weekday cap.*

**Database:** PostgreSQL (SQL). Chosen because the data has fixed relationships and the must-never-break invariant is **accounting correctness** — which relational gives us for free via foreign keys, unique constraints, and transactions.

---

## Entities (the nouns we store)

| Entity | What it represents |
|---|---|
| `user` | An account — identity, login, public display name |
| `track` | A challenge type (reference data): no_sugar, no_junk, workout, deep_work, ALL |
| `ruleset` | One complete version of the game's rules (the "rulebook") — e.g. `standard_90`. Config/reference data. |
| `phase_rule` | One phase's numbers within a ruleset (length, cheat allowance, rest cap) — the rulebook's "pages" |
| `enrollment` | One **attempt** at a run — the live game state; points to the `ruleset` it plays under |
| `rest_day` | A pre-scheduled rest day for an action task in an enrollment |
| `checkin` | One day's resolved result for an enrollment (the atomic unit) |
| `all_task_detail` | Per-task result for an `ALL` check-in only (reference detail) |

**Not stored — derived:**
- **current phase / current day** — from `start_date` and the calendar (see "Day resolution").
- **Leaderboard** — computed by ordering active enrollments in a track by score.
- **Score** — `best streak this run` (see Scoring). Derived from check-ins.
- **cheat_used** — `COUNT(off)` within the current phase window (see Resolved #2).
- **personal best** — per track, = MAX(best streak) over the user's enrollments in that track (cache optional).

---

## ER Diagram (structure)

```mermaid
erDiagram
    USER ||--o{ ENROLLMENT : "starts"
    TRACK ||--o{ ENROLLMENT : "chosen in"
    RULESET ||--o{ PHASE_RULE : "has pages"
    RULESET ||--o{ ENROLLMENT : "governs"
    ENROLLMENT ||--o{ CHECKIN : "has daily"
    ENROLLMENT ||--o{ REST_DAY : "pre-schedules"
    CHECKIN ||--o{ ALL_TASK_DETAIL : "details (ALL only)"

    USER {
        int id PK
        string email "UK on lower(email); login identity"
        string username "optional real name; NOT unique"
        string password_hash
        string display_name "UK on lower(display_name)"
        timestamp created_at
    }
    TRACK {
        int id PK
        string name UK "no_sugar|no_junk|workout|deep_work|ALL"
        bool allows_rest
    }
    RULESET {
        int id PK
        string name UK "e.g. standard_90"
        string description
        smallint num_phases "CHECK > 0"
        smallint total_days "= SUM(phase_rule.day_length)"
        timestamp created_at
    }
    PHASE_RULE {
        int id PK
        int ruleset_id FK
        smallint phase_number "CHECK > 0"
        smallint day_length "days in phase; CHECK > 0"
        smallint cheat_allowance "CHECK >= 0"
        smallint rest_cap "per phase per task; CHECK >= 0"
    }
    ENROLLMENT {
        int id PK
        int user_id FK
        int track_id FK
        int ruleset_id FK
        smallint attempt_number
        date start_date
        string status "active|eliminated|completed"
        timestamp created_at
    }
    REST_DAY {
        int id PK
        int enrollment_id FK
        string task "workout|deep_work"
        smallint day_number "CHECK > 0"
    }
    CHECKIN {
        int id PK
        int enrollment_id FK
        smallint day_number "CHECK > 0"
        string status "clean|off|rest"
        string source "user|auto"
        timestamp created_at
    }
    ALL_TASK_DETAIL {
        int id PK
        int checkin_id FK
        string task "sugar|junk|workout|deep_work"
        string status "clean|off|rest"
    }
```

---

## Rule config — `ruleset` + `phase_rule`

**The shape.** `ruleset` is one full version of the game (the rulebook). `phase_rule` holds one row per phase of a ruleset (the rulebook's pages), each pointing back to its `ruleset` via `ruleset_id`. `enrollment` points to the `ruleset` it plays under via its own `ruleset_id`. v1 seeds exactly **one** ruleset: `standard_90`.

**Why split into two tables (not one flat `phase_rule`).** A flat table keyed only by phase number gives us just one of the three things Resolved #1 requires. The parent `ruleset` grouping is what delivers the other two:
- **Many rulebooks coexisting** — Model B's variable-length contests are a new `ruleset` row + its own `phase_rule` pages, running alongside `standard_90`. A flat table has no way to say "these rows are game A, those are game B."
- **History stays correct** — because each `enrollment` points at its ruleset, adding or versioning a rulebook never touches players mid-run.

**How the tables connect (foreign-key direction).** Children hold the parent's id: `phase_rule.ruleset_id → ruleset.id`, and `enrollment.ruleset_id → ruleset.id`. A parent never points down to its children. `enrollment` and `phase_rule` have **no** direct FK between them — they are joined *indirectly* through their shared `ruleset_id` value. A FK enforces integrity ("this id must exist"); it is **not** required to query across tables — a lookup only needs matching column values. Example — "player in phase 3, how many cheat days?": read the enrollment (`ruleset_id` + derived current phase), then `SELECT cheat_allowance FROM phase_rule WHERE ruleset_id = <that> AND phase_number = 3`. The `ruleset` row itself isn't visited for this; it's the shared anchor the two tables agree on.

**`ruleset`**

| column | type | notes |
|---|---|---|
| `id` | `INT GENERATED ALWAYS AS IDENTITY` PK | modern Postgres, not `SERIAL` |
| `name` | `TEXT` UNIQUE NOT NULL | e.g. `standard_90` |
| `description` | `TEXT` | human label |
| `num_phases` | `SMALLINT` NOT NULL | CHECK > 0 (9 for v1) |
| `total_days` | `SMALLINT` NOT NULL | 90 for v1; must equal SUM(phase_rule.day_length) — validated at seed |
| `created_at` | `TIMESTAMPTZ` NOT NULL DEFAULT now() | |

**`phase_rule`**

| column | type | notes |
|---|---|---|
| `id` | `INT GENERATED ALWAYS AS IDENTITY` PK | |
| `ruleset_id` | `INT` NOT NULL FK → `ruleset(id)` | the grouping key |
| `phase_number` | `SMALLINT` NOT NULL | CHECK > 0 |
| `day_length` | `SMALLINT` NOT NULL | days in the phase (10 for v1); CHECK > 0 |
| `cheat_allowance` | `SMALLINT` NOT NULL | 5→0; CHECK >= 0 |
| `rest_cap` | `SMALLINT` NOT NULL | max rest per phase per task (3); CHECK >= 0. *(Superseded for v1's rest model by the weekday-count cap — see the `rest_day` amendment note. **KEPT, decision 2026-09-15** — retained for Model B / future rulesets that may use per-phase rest rules; v1's weekday-count model does not read it. Forward-compatibility over schema cleanup.)* |

Constraints: `UNIQUE(ruleset_id, phase_number)`.

**Rulebooks are immutable once in use (binding discipline).** To change rules, create a **new** `ruleset` (e.g. `standard_90_v2`) and point new enrollments at it — never `UPDATE` an in-use ruleset's numbers in place, which would change the rules under players mid-run and break the cheat-accounting invariant. The foreign key gives the *ability* to preserve history; this discipline is what makes it true.

**Seed for `standard_90`** (ruleset id 1):

| phase_number | day_length | cheat_allowance | rest_cap |
|---|---|---|---|
| 1 | 10 | 5 | 3 |
| 2 | 10 | 4 | 3 |
| 3 | 10 | 3 | 3 |
| 4 | 10 | 2 | 3 |
| 5 | 10 | 1 | 3 |
| 6 | 10 | 0 | 3 |
| 7 | 10 | 0 | 3 |
| 8 | 10 | 0 | 3 |
| 9 | 10 | 0 | 3 |

---

## Game-state tables (finalized 2026-09-13)

**`user`** — identity/login. *(Amended 2026-09-13: `email` added as the sole login identity; `username` redefined as an optional, non-unique real name.)*

| column | type | constraint |
|---|---|---|
| `id` | `INT GENERATED ALWAYS AS IDENTITY` | PK |
| `email` | `TEXT` NOT NULL | **login identity**; unique index on `lower(email)` — case-insensitive, one account per address |
| `username` | `TEXT` | **optional (nullable)**, the user's real/full name; **NOT unique** (names collide) — no unique index. Not shown in v1 (reserved for v2 profiles) |
| `password_hash` | `TEXT` NOT NULL | bcrypt hash; never the raw password |
| `display_name` | `TEXT` NOT NULL | unique index on `lower(display_name)` — leaderboard identity must be unambiguous |
| `created_at` | `TIMESTAMPTZ` NOT NULL DEFAULT now() | |

Login is by **email + password** (not username). The `lower(email)` unique index is the account-identity guard.

**`track`** — reference data, 5 fixed rows, seeded once.

| column | type | constraint |
|---|---|---|
| `id` | `INT GENERATED ALWAYS AS IDENTITY` | PK |
| `name` | `TEXT` NOT NULL | UNIQUE — the 5 values |
| `allows_rest` | `BOOLEAN` NOT NULL | true for workout / deep_work / ALL |

Seed: `no_sugar`/false, `no_junk`/false, `workout`/true, `deep_work`/true, `ALL`/true. (No `CHECK` on `name` — the seed controls the values.)

**`enrollment`** — one attempt at a run; the live game state.

| column | type | notes |
|---|---|---|
| `id` | `INT GENERATED ALWAYS AS IDENTITY` PK | |
| `user_id` | `INT` NOT NULL FK → `user(id)` | who's playing |
| `track_id` | `INT` NOT NULL FK → `track(id)` | which challenge |
| `ruleset_id` | `INT` NOT NULL FK → `ruleset(id)` | rulebook, pinned at start |
| `attempt_number` | `SMALLINT` NOT NULL | 1st, 2nd… attempt at this track |
| `start_date` | `DATE` NOT NULL | day 1 of this run |
| `status` | `TEXT` NOT NULL | `CHECK (status IN ('active','eliminated','completed'))` |
| `created_at` | `TIMESTAMPTZ` NOT NULL DEFAULT now() | |

- **`current_phase` / `current_day` are NOT stored** — derived from `start_date` + the calendar (see "Day resolution"). Consistent with the derive-everything stance (cheat_used, score also derived).
- **One active challenge per user** enforced at the DB level with a **partial unique index** — the rule can't be broken even by buggy app code:

```sql
CREATE UNIQUE INDEX one_active_per_user
  ON enrollment (user_id)
  WHERE status = 'active';
```

A user may accumulate many eliminated/completed rows, but never two active ones.

- **Leaderboard support index** — the leaderboard filters "active enrollments in track X" on every load. A **partial** index keeps that lookup a direct jump and, crucially, stays small: it indexes only active rows, so the ever-growing pile of eliminated/completed attempts never bloats it.

```sql
CREATE INDEX enrollment_leaderboard
  ON enrollment (track_id)
  WHERE status = 'active';
```

  The score *sort* can't be indexed (score is derived from check-ins); this index only accelerates the *filter*. Per-enrollment streak computation reads check-ins via the existing `UNIQUE(enrollment_id, day_number)` index.

**`checkin`** — the atomic unit, one row per resolved day.

| column | type | notes |
|---|---|---|
| `id` | `INT GENERATED ALWAYS AS IDENTITY` PK | |
| `enrollment_id` | `INT` NOT NULL FK → `enrollment(id)` | |
| `day_number` | `SMALLINT` NOT NULL | which day of the run (1…); CHECK > 0 |
| `status` | `TEXT` NOT NULL | `CHECK (status IN ('clean','off','rest'))` |
| `source` | `TEXT` NOT NULL | `CHECK (source IN ('user','auto'))` — player-submitted vs app-generated on a no-show |
| `created_at` | `TIMESTAMPTZ` NOT NULL DEFAULT now() | |

Constraint: **`UNIQUE(enrollment_id, day_number)`** — one check-in per day per run; a day can never be double-resolved. This is what makes the cheat count trustworthy.

**`rest_day`** — the pre-scheduled rest plan, set at enrollment.

| column | type | notes |
|---|---|---|
| `id` | `INT GENERATED ALWAYS AS IDENTITY` PK | |
| `enrollment_id` | `INT` NOT NULL FK → `enrollment(id)` | |
| `task` | `TEXT` NOT NULL | `CHECK (task IN ('workout','deep_work'))` |
| `day_number` | `SMALLINT` NOT NULL | which day is the rest day; CHECK > 0 |

- **`phase` is NOT stored** — derived from `day_number` via cumulative `day_length`.
- **Amended 2026-09-13 (rest model):** rest is chosen by the user as **weekdays** (`monday…sunday`), and the service **expands** those into `day_number` rows across the 90 days (using `start_date`) before writing them here. The cap is no longer per-phase — it is **"≤ 3 rest weekdays per action task"** (a static count enforced in the boundary validator; every occurrence of a chosen weekday becomes a rest day). Action tasks only (`workout`, `deep_work`); avoidance tracks get none. *Resolved 2026-09-15: `phase_rule.rest_cap` is **KEPT** (not dropped) — retained for Model B / future rulesets, even though v1's weekday-count model does not read it. Forward-compatibility over cleanup.*
- Constraint: **`UNIQUE(enrollment_id, task, day_number)`** — can't schedule the same rest twice.

**`all_task_detail`** — per-task breakdown, `ALL` check-ins only.

| column | type | notes |
|---|---|---|
| `id` | `INT GENERATED ALWAYS AS IDENTITY` PK | |
| `checkin_id` | `INT` NOT NULL FK → `checkin(id)` | |
| `task` | `TEXT` NOT NULL | `CHECK (task IN ('sugar','junk','workout','deep_work'))` |
| `status` | `TEXT` NOT NULL | `CHECK (status IN ('clean','off','rest'))` |

Constraint: **`UNIQUE(checkin_id, task)`** — one row per task per `ALL` day.

---

## Day resolution — two clocks + missed days (finalized 2026-09-13)

**The cursor derives from the calendar, not from check-in count.** `current_day = (today − start_date) + 1`; the phase is which phase that calendar day falls into via cumulative `day_length`. Execution Camp is a real-time competition — days pass whether or not the player checks in, so a check-in-count clock (which would let a player go quiet and never age) is wrong. `COUNT(checkin)` remains the source for `cheat_used` and streak — but not for "what day is it."

**Missed day (no check-in by day end):** the app auto-resolves it using the *same* first question a live check-in asks — is today a scheduled rest day for the task?
- Scheduled rest day → `rest` (free), `source = 'auto'`.
- Otherwise → `off` (consumes a cheat day; inaction can eliminate), `source = 'auto'`.
- A no-show can **never** be `clean` — `clean` requires the player to affirm the task.
- **`ALL` on a no-show:** each sub-task resolves the same way — a scheduled-rest action task → `rest`; sugar/junk (never rested) and any non-rest action task → `off`; and since any required task `off` makes the whole day `off`, a no-show on `ALL` is `off` unless everything required that day was legitimately rest.

**Consequence:** once every past day has a `checkin` row (materialized), the calendar clock and `COUNT(checkin)` reconverge, so `cheat_used`/streak read off the rows with no gap-handling special cases.

**Where auto-marking happens** (nightly job vs. backfill-on-read) is a **service-layer** decision — Doc 02 parked the scheduler question for that phase. The data model only requires that every past day ends with exactly one `checkin` row; it doesn't care how the row appears.

---

## Data-flow Diagram (how data moves)

```mermaid
flowchart TD
    A(["User signs up"]) --> B["USER row created"]
    B --> C{"Pick challenge<br/>(single track or ALL)"}
    C --> D["ENROLLMENT created<br/>ruleset_id set, status=active"]
    D --> E["Rest days pre-scheduled → REST_DAY rows<br/>validated: max rest_cap per phase per task"]
    E --> F(["Day resolves<br/>(player check-in, OR app auto at day end)"])
    F --> G{"Today a scheduled<br/>rest day for the task?"}
    G -->|"yes"| H["day status = rest"]
    G -->|"no + player acted, all done"| J["day status = clean"]
    G -->|"no + any off / no-show"| K["day status = off<br/>(consumes 1 cheat day)"]
    J --> S
    H --> S["CHECKIN row written (source=user|auto)<br/>(ALL also writes ALL_TASK_DETAIL)"]
    K --> S
    S --> M{"cheat days used ><br/>this phase's allowance?"}
    M -->|"yes"| N["status = eliminated<br/>→ new ENROLLMENT on restart"]
    M -->|"no"| O["advance day / phase (calendar)"]
    O --> P[("Derived: score<br/>best streak this run")]
    N --> P
    P --> Q[/"Leaderboard — computed per track"/]
```

---

## Locked decisions this diagram encodes

- **One active challenge per user** (enforced by the partial unique index); a challenge is a single track or `ALL` (no pairs).
- **New enrollment per attempt** — elimination/restart creates a fresh `enrollment`, keeping each attempt's check-ins separable and restart-count free.
- **Each enrollment points to a `ruleset`** — the rulebook it plays under is fixed at enrollment, so rule changes never affect players mid-run.
- **Day states:** `clean` / `off` / `rest`. `off` consumes one cheat day; exceeding the phase allowance = eliminated. A no-show auto-resolves to `rest` (if scheduled) or `off`, never `clean`.
- **Rest is pre-scheduled at enrollment** (per action task, independent). *(Amended 2026-09-13: the cap is now "≤ 3 rest weekdays per action task"; the user picks weekdays and the service expands them to `day_number` rows — see the `rest_day` amendment note.)* Check-in is a dumb lookup against the schedule.
- **`ALL` collapses to one day-status** on `checkin`; per-task detail is stored separately in `all_task_detail` for reference. Any required task `off` → whole day `off`. On an `ALL` rest day, action tasks may be rested but sugar/junk must still be clean.
- **`track.allows_rest`** distinguishes action tracks (workout, deep_work, ALL) from avoidance tracks (no_sugar, no_junk, which get no rest).

---

## Scoring & Leaderboard (locked)

**Score = best streak this run.**
- `streak` = consecutive days with **no `off`**. `clean` extends it; a scheduled `rest` day does **not** break it; an `off` resets the *current* streak to 0.
- The **score** is the *best* (longest) streak reached during the current run — a high-water mark.
- **Elimination is the only thing that resets the score to 0** (the run restarts at Phase 1, Day 0).
- **Tiebreak:** (1) fewer total cheats this run, (2) reached the streak first (earlier).
- **Leaderboard** = active enrollments in a track, ordered by score desc, then tiebreaks.

**Why this shape** (after testing ~6 candidates):
- Rewards **consistency**, not seniority — a sloppy veteran stays *catchable*; a disciplined newcomer climbs past them by out-streaking them.
- **No banked tenure:** cumulative-point / compliance-% formulas let a sloppy veteran sit untouchable — rejected.
- **No small-sample trap:** `streak/total×100`-style ratios tie every perfect player at 100 and rank a 78-day streak below a 10-day one — rejected.
- **No phase-weight multiplier:** it makes deep veterans uncatchable (the opposite of the goal) and is redundant — a long streak *already* proves you survived the hard, low-cheat phases.

---

## Resolved (the three previously-open items)

1. **Phase cheat-allowances (5→0)** → **`ruleset` + `phase_rule` config tables** (see "Rule config"), seeded once + cached. Split into a rulebook parent (`ruleset`) and per-phase pages (`phase_rule`) so that: values are tunable without redeploy (a data `UPDATE`, not a code change + restart); Model B variable-length contests become a new `ruleset` row running alongside `standard_90`; and historical rule-sets stay possible because each `enrollment` pins its own `ruleset_id` and in-use rulebooks are treated as immutable (new rules = new ruleset version, never an in-place edit).
2. **`cheat_used`** → **derived**, not stored. `COUNT(off)` in the current phase window, compared to `phase_rule.cheat_allowance`. The phase window is the range of `day_number` belonging to the current phase — computed as the **cumulative sum of prior phases' `day_length`** for that enrollment's ruleset (`start = SUM(day_length for phase < P) + 1`, `end = start + day_length(P) - 1`), **not** a hardcoded `(P-1)*10+1 .. P*10`. For `standard_90` every phase is 10 days so the numbers match, but the general (cumulative) form is required so Model B's variable-length phases don't break the invariant. Single source of truth (check-ins), can't drift, and a small bounded row-count to scan regardless of scale.
3. **Score** → **best streak this run** (see Scoring). Derived from check-ins.
