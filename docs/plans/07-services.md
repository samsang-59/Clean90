# Execution Camp — Doc 07: Service Layer (Business Logic)

*Status: LOCKED (2026-09-15). The core business logic every controller delegates to — designed on top of the controllers (Doc 06). This is where the "real work" finally lives: the pure computations, the transactions, the check-in resolution machine, the derived streak/cheat/rank math, and the scheduled sweep. It does **not** contain HTTP shaping (controller, Doc 06) or raw SQL (repository, Doc 08 next).*

---

## What the service layer is

The controllers (Doc 06) are thin bouncers: they receive a validated request, pull `user_id` from the token, hand off, and translate the result into an HTTP status. **Everything meaningful they hand off lands here.** A service does the checks, the business rules, the transactions, and the derived math — then returns a plain result object the controller maps to a status code.

---

## Cross-cutting decisions (bind the whole layer)

### 1. One service file per resource — not per controller action

Files: `auth.service`, `enrollment.service`, `checkin.service`, `track.service`, `dashboard.service`, `leaderboard.service`, **plus** one shared `scoring.service`.

A resource's several actions (register *and* login) live in one file and share helpers. Splitting per action would inflate the codebase for no gain.

### 2. Services return a result object — they do not throw

Every service returns a JSON result object: `{ ok: true, ... }` on success, `{ ok: false, field?/code? }` on a handled failure. The controller reads it and maps to HTTP. Chosen over throwing typed errors for a cleaner, more structured seam between the two layers.

### 3. `scoring.service` is a pure calculator toolbox (the Option-A boundary)

Scoring functions are **pure**: they take already-fetched data as arguments and return numbers. **No database access lives inside them.** The calling service owns the fetch (via the repository) and passes the data in.

- **Data flows *in* as arguments; computed numbers flow *out*.** Scoring is not a data hub — raw fields (the enrollment row, `display_name`, the track) come straight from the repository, never through scoring.
- **Why not let scoring fetch its own data (Option B)?** Two reasons. (a) It would hide DB access inside the reusable unit, making it un-unit-testable without a DB mock. (b) The leaderboard computes scores for the whole field — 500 players would become 500 hidden queries (the N+1 problem). Option A lets the caller batch to **one** query, then loop the pure computation in memory.

---

## `scoring.service` — the shared math (designed first; everything depends on it)

Four pure functions. Each is trivially unit-testable with a fake input.

### `computeStreak(checkinRows)` → `{ current, best, bestReachedDay }`

Walk the run's check-in rows in day order, carrying a running count:

- `clean` → `current + 1`
- `rest` → **flat** (unchanged — a rest day holds the streak but earns nothing)
- `off` → reset `current` to `0`
- track `best = max(best, current)` each step; when `current` **strictly** exceeds the old best (a new record), record `bestReachedDay = that row's day_number` — the *first* day the peak was hit (ties never overwrite it)

`current` = the trailing streak right now. `best` = the high-water mark = **the score**. `bestReachedDay` feeds rank tiebreak 2.

### `resolvePhase(rulesetPhases, currentDay)` → `{ phaseNumber, start, end, cheatAllowance }`

Walk the ruleset's phases cumulatively until `currentDay` falls inside a window:

```
start = (sum of all earlier phases' day_length) + 1
end   = start + (this phase's day_length) − 1
```

This cumulative form works for **both** fixed-length (`standard_90`) and variable-length (Model B) rulesets — verified: `[10×9]` → 1–10, 11–20 … (identical to the old `(P−1)×10+1`); `[5,7,3]` → 1–5, 6–12, 13–15. `currentDay = today − start_date + 1`.

`resolvePhase` is a **shared leaf** called directly by cheat-count, the dashboard (to display phase/day), and the check-in service (elimination) — it is not funnelled through any one of them.

### Cheat-count (two pure functions the service composes)

- `countOffsInWindow(checkinRows, start, end)` → `cheatUsed` (tally of `off` rows with `day_number` in `[start, end]`).
- `cheatLeft = cheatAllowance − cheatUsed` (arithmetic, in the service).
- **Elimination** = `cheatUsed > cheatAllowance` — **strictly** greater. Using your full allowance is allowed; exceeding it is what eliminates you.

### `rankPlayers(playersWithStats)` → ordered list, each tagged with its rank

A pure sort applying a **3-level comparator**:

1. **score** — higher wins
2. **total cheats this run** — fewer wins (only if score tied)
3. **reached the streak first** — **by day-number** (only if score *and* cheats tied)

**Tiebreak 2 is measured by day-number, not calendar time** — whoever hit the streak at a lower day-of-their-own-run wins (18 days to reach an 18-streak beats 40 days to reach it). This keeps the join date neutral *and* rewards efficiency.

**Shared ranks:** tied players **share** a rank number — `rank = (players strictly ahead) + 1`, competition-style with gaps (…1, 2, 2, **4**…), not dense (…2, 2, **3**…). Sharing a rank sharpens the rivalry to climb *above* rather than sit level. A true 3-way exact tie is astronomically rare.

---

## `auth.service`

### `register(validatedBody)` — body `{ email, username?, password, display_name }`

Check email taken → check display_name taken → bcrypt-hash the password (**salt rounds 10**) → insert the user → read back the DB-generated `id` → mint the JWT.

- Success → `{ ok: true, token, user: { id, email, username, display_name } }`
- Conflict → `{ ok: false, field: 'email' | 'display_name' }` — from the pre-check, **or** from catching a `23505` unique-violation on the named index (the race backstop). Email is checked first because it is the sole login identity: if it's taken, registration is impossible regardless of the display name.

### `login(validatedBody)` — body `{ email, password }`

Fetch the user by email → bcrypt-compare → mint the JWT.

- Success → `{ ok: true, token, user: { id, email, username, display_name } }`
- Any failure (no such email **or** wrong password) → `{ ok: false }` → the controller returns a single generic 401 (anti email-enumeration). No field-level hints.

### JWT and index details

- **Payload = `{ user_id }` only.** A JWT payload is base64-readable (signed, not encrypted), so the login identity (email) must not sit in it. `user_id` is permanent (email can change in v2), and every protected route already queries by `user_id` — so zero extra lookups. Minted **after** insert (needs the generated id). **Expiry 7 days.** Secret from `.env`.
- The user summary deliberately includes `username` even though v1 doesn't display it.
- **Named unique indexes:** the email and display_name unique indexes get explicit, stable names (e.g. `user_email_unique`, `user_display_name_unique`), and the `23505` catch matches those exact strings. The DB name and the code string must be identical or the race-mapping silently fails.

---

## `enrollment.service`

### `getMyRun(userId)` — the `/me` read

Fetch the caller's active enrollment by `user_id` (ownership by derivation). Found → return it; none → return `null` (the "pick a challenge" state, not an error).

### `createEnrollment(userId, validatedBody)`

1. Pre-check "one active challenge" (+ the `one_active_per_user` partial-unique index as the race backstop).
2. Fill the server-derived fields the client is forbidden to send: `ruleset_id = standard_90`, `attempt_number = priorAttempts + 1`, `start_date = today`, `status = active`.
3. **Expand** the chosen rest weekdays into concrete `day_number` rows.
4. Write the enrollment row + all rest_day rows in **one transaction**.

Success → `{ ok: true, enrollment }`; already active → `{ ok: false }` → 409.

### `expandRestDays(startDate, totalDays, chosenWeekdays)` → `[day_number]` (pure)

Day 1 is `start_date`, so `weekday(D) = (weekday(startDate) + (D − 1)) mod 7`. For each `D` in `1…totalDays`, if `weekday(D)` is one of the chosen weekdays, `D` is a rest day. For an **ALL** run, run the expansion twice (workout list + deep_work list), tagging rows `task = 'workout' | 'deep_work'`; avoidance tracks get none. (With ≤3 weekdays this yields ~39 rest days out of 90 for that task — accepted: it's fair, per-track, and open to everyone.)

### Transaction order (inside one transaction)

```
insert enrollment  → get the generated enrollment_id
build rest_day rows with that id (from the expansion)
insert all rest_day rows
COMMIT   (any failure → ROLLBACK)
```

Rest days need the generated `enrollment_id`, and a half-scheduled enrollment would corrupt check-in resolution and cheat-counting (both read the schedule) — so it must be all-or-nothing.

---

## `checkin.service` — the resolution machine

**Common flow (both track types):** get the active enrollment by `user_id` (none → `{ ok: false, code: 'no_active' }` → 409). Derive `day_number = today − start_date + 1`. Already-checked-in guard: pre-check + the `UNIQUE(enrollment_id, day_number)` backstop → 409. Then resolve, write in one transaction, run elimination.

**Return shape (both cases):** `{ ok: true, status: resolved, eliminated: boolean }`. The `eliminated` flag is a **routing signal** for the client: `false` → the app refreshes the dashboard (which shows the numbers); `true` → the app shows the eliminated screen. The response stays **lean** — it does not recompute points/streak/best; the dashboard is the single derived source for those.

**Elimination** = the shared logic (`resolvePhase` + `countOffsInWindow` + `> allowance`), computed **in memory** (offs already in the window + 1 for this off), only run if the resolved day is `off` (clean/rest can never eliminate). The nightly job calls this **same** logic after an auto-off — one piece, two callers. The check-in insert and the possible `eliminated` flip are one transaction.

### Single track

Body is `status` (`clean` | `off`), required — so there is no "omitted" case. **Rest-schedule override:** if this `day_number` is a scheduled rest for the track's task (only workout/deep_work have rest rows), the resolved status is `rest` and the submitted value is ignored (rest wins from the schedule); otherwise the resolved status is the submitted value. Write one `checkin` row (`source: 'user'`) in a transaction. Run elimination if the day is `off`.

### ALL track

Body: sugar + junk required, workout + deep_work optional.

**Stage 1 — resolve each of the 4 tasks:**

| Task | Resolution |
|---|---|
| sugar, junk | = submitted (never rest) |
| workout, deep_work | scheduled rest today → `rest` (ignore submitted, present or not); not rest + present → submitted; **not rest + omitted → reject (400)** |

**Stage 2 — collapse to one day-status** using only the **required** tasks today (sugar + junk always; workout/deep_work only if not rested — rested tasks are excluded, they're free): any required task `off` → day `off`; all required tasks `clean` → day `clean`.

> **Key property:** an ALL day-status is only ever `clean` or `off`, **never `rest`** — sugar/junk are always required and can't rest, so something must always be actively clean. Individual `all_task_detail` rows *can* be `rest`.

**Stage 3 — write (one atomic transaction):** the `checkin` row (`status` = the collapsed `clean`/`off`) **plus** 4 `all_task_detail` rows (sugar, junk, workout, deep_work, each with its resolved `clean`/`off`/`rest`). Atomic so the day's status can never contradict its task details.

**Stage 4 — elimination** if the day is `off`.

### The 400 reject

Fired **only** for an **incomplete submission** — a check-in request that arrives with a live (not-rested-today) action task missing from the payload. This is *not* the same as a total no-show (no request at all), which the nightly job turns into `off`. Reject rather than default because omitting → `off` would unfairly burn a cheat for a dropped field (corrupting the cheat count), and omitting → `clean` would be a free-pass exploit. In practice a safety net (a good client requires all live tasks before submit); it guards against a misbehaving or malicious client.

---

## `dashboard.service`

Fetch the user's **most-recent** enrollment (not active-only) and **branch on status** → different client pages:

| Status | Page |
|---|---|
| active | live dashboard |
| completed | winner page |
| eliminated | eliminated page |
| *(no enrollment at all)* | pick-a-challenge |

*(This extends Doc 06's active-only view so the dashboard can surface the completed and eliminated states too.)*

**Active path:** one fetch of the player's check-ins, reused for both `computeStreak` and `countOffsInWindow` (don't query twice). Compose: `currentDay` → `resolvePhase` → `computeStreak` → `countOffsInWindow` → `cheatLeft`; **rank** comes from `leaderboard.service`'s shared ranking function (pluck out *my* position). **Payload:** phase · day · cheatLeft · current streak · score · rank.

**Winner page (completed):** rank achieved + best streak + two CTAs — new track *or* retry the same track (both create a new enrollment; retry = same track, `attempt_number + 1`; a completed run isn't active, so the one-active rule already allows re-enrolling). **Eliminated page:** a "try again" CTA → new enrollment.

---

## `leaderboard.service`

### `getLeaderboard(track, { limit, page }, userId)`

Built on the **shared** `assembleRankedTrack(track)` (exported — the dashboard calls it too):

1. One batched query of all **active** enrollments in the track (uses the `enrollment_leaderboard` partial index) + their check-ins.
2. Per player: `computeStreak` (score + bestReachedDay) + a total-off count (over the **whole** run — different from the phase-window `cheatUsed`).
3. Build the stats array `{ enrollmentId, userId, display_name, score, totalCheats, bestReachedDay }`.
4. `rankPlayers(...)` → the full ordered list with shared ranks.

Then `getLeaderboard` shapes it: **top-N** = offset paging (skip `(page − 1) × limit`, take `limit`); **my-rank** = find the caller by `userId` in the *full* ranked list (`null` if they're not in this track). Return `{ ok: true, topN, myRank }`. Empty board → `topN: []`, `myRank: null`, still 200.

**Row (lean):** `{ rank, display_name, score }`. The my-rank strip uses the same shape. `display_name` is shown deliberately — it's the public handle and the dopamine lever. (A badge/designation system is a documented future addition — see Open items.)

The dashboard reuses `assembleRankedTrack` and just plucks its own position — one ranking implementation, no duplication.

---

## `track.service` (trivial — reference data)

- `listTracks()` → all 5 track rows → 200 + list.
- `getTrack(name)` → fetch by name; found → row; none → `null` → 404. No validator — the DB lookup *is* the check.

Rows return `{ name, allows_rest, description }`. Reference data (5 fixed seeded rows) — cacheable in principle, but a 5-row query is microseconds, so no cache. (See Schema amendments for the `description` column.)

---

## The nightly no-show job (the scheduled sweep)

Users pass days whether or not they check in (Doc 03 — the calendar clock keeps moving). Every past day must end with exactly one `checkin` row, so streak/cheat/rank always read off complete data with no gaps. This job is the safety net.

**Per active enrollment:**

1. Find every **past day with no check-in row** (a no-show), in day order.
2. Resolve each: **scheduled rest → `rest`**, else **`off`**, always `source: 'auto'`, **never `clean`** (clean requires the user to affirm the task). An ALL no-show collapses to `off` (sugar/junk auto-`off`).
3. Run the **shared elimination check** as it goes — if an auto-`off` trips elimination, **stop** materializing further days (the run ended on that day) and mark `eliminated`.
4. If not eliminated and `currentDay > total_days` → mark **`completed`** (survived all 90 — the win).

It reuses everything (`resolvePhase`, `countOffsInWindow`, the elimination logic) — no new game rules, just the scheduled application of the existing ones.

### Infrastructure decisions

- **Timezone (v1): fixed to India (`Asia/Kolkata`, IST).** The app's user base is Indian for now. This is held as **one config value** that every "what day is it / has this day ended" calculation reads from — never scattered. **Worldwide upgrade path (later):** add a `timezone` column to `user` defaulting to `'Asia/Kolkata'`, and change the day-boundary function from "read the global constant" to "read this user's timezone." Existing Indian users are unaffected (their default is IST); new international users get their own. An additive migration behind the one seam — no rewrite.
- **Scheduler (v1): `node-cron`, in-process.** Simplest — a library inside the app schedules the job. **Note:** at multi-instance scale an in-process cron double-fires, so the upgrade is external OS cron (one scheduled script, independent of app copies) or a lock; a job queue (BullMQ + Redis) is the real-scale tool. Same clean-seam-upgrade-later pattern.
- **Grace window: 15 minutes.** The job runs at **00:15 IST**, resolving the day that fully ended at midnight. The `UNIQUE(enrollment_id, day_number)` constraint already prevents any corruption from a late check-in racing the job (the loser just gets a clean 409), so the grace is purely a fairness kindness — it stops the job from occasionally beating an on-time, last-second honest check-in and marking it `off`.

---

## Caching decision (whole read-side)

**No cache in v1.** Rank is recomputed on read (the derive-everything stance). A score/leaderboard cache was rejected for v1 because it fights that stance (reintroduces staleness) and its invalidation must be remembered by *every* check-in-writing path — the live check-in, the nightly job, elimination, and every future feature — where a single missed path produces ghost/stale entries on the leaderboard, i.e. the cheat/score invariant silently lying. All to save single-digit milliseconds at v1 scale.

**Scaling path (documented, additive behind the one shared ranking seam — no rewrite):** a denormalized `score` column on `enrollment` updated per check-in; *or* a periodic leaderboard-snapshot table; *or* a short-TTL cache inside the shared function. Added only when load actually demands it.

---

## Schema amendments (apply at schema-cleanup)

- **`track` gains a `description TEXT` column**, seeded for all 5 tracks. Reason: server-driven track copy tunable without an app redeploy (matters for the Play Store mobile app), and consistent with the forward-compatibility directive. `track` list/detail now return `{ name, allows_rest, description }`.

---

## Open items

- **`phase_rule.rest_cap` (from Doc 03):** ~~undecided~~ **Resolved 2026-09-15 — KEPT.** v1's weekday-count rest model does not read it, but it is retained for Model B / future rulesets that may use per-phase rest rules. Forward-compatibility over cleanup.
- **Badge + designation system (to discuss, likely v2):** level tiers tied to progress (e.g. completing 3 phases / 30 days → a badge + a "cool name" shown by the player's name). **Derive-only** — a badge/name is a pure function of phases-survived / best-streak / day, computed like everything else, so it needs no new storage and no redesign; it slots in behind the same seams. Naming the tiers is a dedicated future session.

---

## Next layer

**Repository** — the SQL. Every DB read and write the services above call (`findUserByEmail`, `insertUser`, `getActiveEnrollment`, `insertEnrollmentWithRestDays`, `getCheckinsForEnrollment`, `getActivePlayersInTrackWithCheckins`, etc.) becomes a concrete, parameterized query against the Doc 03 schema. This is the last layer before the database itself.
