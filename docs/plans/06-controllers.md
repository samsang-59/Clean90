# Execution Camp — Doc 06: Controllers (Orchestration Layer)

*Status: LOCKED (2026-09-14). The controller for every route, designed on top of the validators (Doc 05). This layer decides **orchestration and HTTP shape only** — it does not contain the business logic itself (that is the service layer, Doc 07 next), nor DB queries (repository).*

---

## What a controller is here (the core stance)

**The controller is a thin middleman / bouncer.** For every route it does exactly three things:

1. **Receive** the already-validated request (Zod guaranteed the shape in Doc 05) and pull server-side identity — `user_id` from the JWT.
2. **Hand off** to the service, which does the *real* work (checks, business logic, DB access, transactions, and JWT minting).
3. **Translate** the service's outcome into an HTTP response + status code.

No business logic, no DB queries, no transactions live in the controller. Everything meaningful is delegated down. This keeps controllers boring and uniform — the interesting design lands in the service (Doc 07).

---

## Recurring pattern 1 — pre-check + DB backstop

Used everywhere a "must be unique" or "only one allowed" rule exists (email, display_name, one-active-enrollment, one-check-in-per-day). Two parts working together:

- **Pre-check** — the service asks the DB first ("does this email exist?", "any active enrollment?"). Gives a **clean, specific error message** in the normal case.
- **DB backstop** — a unique index/constraint (Doc 03) is the **real guarantee**. It closes the *race*: two requests arriving a millisecond apart can both pass a pre-check (neither has written yet), so the pre-check alone is not safe. The DB rejects the second write with a unique-violation, and the service **catches that error** and returns the same clean message.

**The pre-check is UX; the DB constraint is truth.** Both are required — never the pre-check alone.

## Recurring pattern 2 — transaction = all-or-nothing DB writes

Whenever a single logical action writes **more than one row**, those writes are wrapped in one transaction so no half-finished state can ever exist. Important scope note: **a transaction protects work happening inside the database, not the network.** A request that never reaches the server leaves nothing half-written — that case is covered by the nightly no-show job + safe retry (see Check-ins).

## Recurring pattern 3 — ownership by derivation, not by id

Routes that touch a user's own data (`/enrollments/me`, `/dashboard`, `/checkins`) find the row **by the token's `user_id`**, never by a client-supplied id. So there is no id to abuse and **no separate ownership check is needed** — you can only ever reach your own row. (This is exactly why Doc 04 chose `/me` over `/enrollments/:id`.)

---

## The controllers, route by route

### Auth — Register · `POST /api/v1/auth/register`
Thin controller forwards the validated body to the register service. The **service** does the whole job:
- Check **email** uniqueness **first** → if taken, stop and report it.
- Else check **display_name** uniqueness → if taken, report it.
- Else **bcrypt-hash** the password and create the user.
- **Backstop:** unique indexes on `lower(email)` and `lower(display_name)` (Doc 03) catch any race; the service catches the unique-violation and maps it to the same conflict response.
- **Mint the JWT** and return it (service mints, controller stays thin).

**Why email is checked first:** email is the sole login identity. If the email is already taken, registration is impossible no matter what display name is chosen — so there is no point checking the name. Report the email conflict and return.

| Outcome | HTTP |
|---|---|
| Success | **201 Created** + JWT |
| Email or display_name taken | **409 Conflict** + `{ field, message }` |

`field` = `"email"` or `"display_name"` so the client can point the message at the right input box (machine-readable marker, not just a sentence). If both are taken, `field` = `"email"`.

### Auth — Login · `POST /api/v1/auth/login`
Thin controller forwards to the login service. The **service**: fetch user by email → **bcrypt-compare** the password → mint the JWT on success.
- On **any** failure (no such email *or* wrong password) return a **single generic** `"invalid email or password"` — never distinguish the two, to prevent **email enumeration**. No field-level hints.

| Outcome | HTTP |
|---|---|
| Success | **200 OK** + JWT |
| Any auth failure | **401 Unauthorized** + generic message |

### Enrollments — Create · `POST /api/v1/enrollments`
Thin controller; `user_id` from token. The **service**:
- **Pre-check "one active challenge"** → if the user already has an active run, stop and report it. **Backstop:** the `one_active_per_user` partial unique index (Doc 03) catches the race; service catches the violation → same conflict response.
- Fill the **server-derived** fields the client is forbidden to send: `user_id` (token), `ruleset_id` = `standard_90`, `attempt_number` (count prior attempts + 1), `start_date` = today, `status` = `active`.
- **Expand** the chosen rest weekdays into concrete `rest_day` (`day_number`) rows across the 90 days.
- Write the **enrollment row + all rest_day rows in ONE transaction** — all-or-nothing. A half-scheduled enrollment (some rest days missing) would corrupt cheat-day accounting, so it must never be possible.

| Outcome | HTTP |
|---|---|
| Success | **201 Created** + new enrollment |
| Already has an active challenge | **409 Conflict** + `{ message }` |

*(Expansion + transaction internals are detailed in the service doc.)*

### Enrollments — Me · `GET /api/v1/enrollments/me`
Thin read. Look up the caller's active enrollment **by token `user_id`** (ownership by derivation — no check needed).

| Outcome | HTTP |
|---|---|
| Active run exists | **200 OK** + enrollment |
| No active run (new user, or eliminated/not restarted) | **200 OK** + `null` |

"No active run" is a **normal state, not an error** — 200 + null lets the app show the "pick a challenge" screen cleanly.

### Check-ins — Create · `POST /api/v1/checkins`
Thin controller; server derives the **enrollment** (token) and **`day_number`** (calendar: `today − start_date + 1`). Body carries **only the result**. The **service** does the logic (detailed in Doc 07): schedule guards (omitted action task → is today a scheduled rest?), **day-status collapse** (any required task `off` → whole day `off`), and `ALL` sub-task resolution.

**Writes, wrapped in a transaction:**
- **Single track** → one `checkin` row. (One row can't half-save, so a transaction isn't strictly required — but it's wrapped anyway for uniformity.)
- **`ALL`** → the `checkin` row **plus** an `all_task_detail` row per task. These **must** be atomic — otherwise the day's overall status could contradict its per-task details.

**"Already checked in today"** — pre-check + the `UNIQUE(enrollment_id, day_number)` backstop → clean **409**, never a raw DB error.
**No active enrollment** (eliminated, or never enrolled — both mean the same thing) → **409** + "no active enrollment — enroll first."

**Network vs DB (important):** the transaction protects **partial DB writes only**. A check-in that never reaches the server is a *different* problem, covered by (1) the **nightly no-show job** auto-resolving the day → `rest` if scheduled else `off`, and (2) safe **retry** — the `UNIQUE` constraint turns a duplicate resend into a 409 instead of a second row.

| Outcome | HTTP |
|---|---|
| Success | **201 Created** + resolved day (`clean`/`off`/`rest`) |
| Already checked in today | **409 Conflict** |
| No active enrollment | **409 Conflict** + message |

### Tracks — List · `GET /api/v1/tracks`
Public thin read. Return the 5 fixed tracks. No token, no edge cases. → **200 OK** + list.

### Tracks — Detail · `GET /api/v1/tracks/:name`
Public thin read. **No validator** (Doc 05) — the **DB lookup itself is the check**: query for `:name`, and an empty result *is* the "doesn't exist" signal.

| Outcome | HTTP |
|---|---|
| Track found | **200 OK** + track |
| Name not one of the 5 | **404 Not Found** |

*Contrast:* `/leaderboard/:track` **does** enum-validate its param (Doc 05), because that value **filters a computation** — cleaner to reject up front than to run machinery on a nonsense track. A detail page just looks up and 404s.

### Dashboard — `GET /api/v1/dashboard`
Protected thin read; `user_id` from token. A **singleton computed view** — nothing stored, everything derived on read, no writes/transaction. The **service composes the whole home screen in one call**, from two sources: enrollment-derived stats **and** the leaderboard **rank** (reusing the *same* rank computation the leaderboard endpoint uses — shared, not duplicated).

**Payload:** current phase · current day · cheat days left · **current streak** · **score (best streak this run)** · rank.

Two distinct streak numbers (Doc 03), both shown:
- **Current streak** — the consecutive-clean run right now; an `off` resets it to 0.
- **Score = best streak this run** — the high-water mark; only **elimination** resets it. **This is the number that drives rank.**

| Outcome | HTTP |
|---|---|
| Active run | **200 OK** + composed dashboard |
| No active run | **200 OK** + "no active challenge" (app shows pick-a-challenge) |

### Leaderboard — `GET /api/v1/leaderboard/:track`
Protected thin read; `:track`/`limit`/`page` validated (Doc 05); `user_id` from token for the "my-rank" piece. The **service** computes: active enrollments in that track ordered by **score desc**, then tiebreaks — (1) fewer total cheats this run, (2) reached the streak first. Response shape = **top-N + my-rank** (scales to thousands without shipping the whole list). Derived read, no writes/transaction.

**Any of the 5 boards is viewable, including a track the caller isn't playing.** So:
- **my-rank** = the caller's rank *if* they have an active enrollment in that track; **`null`** otherwise (app just hides the "you're #N" strip). The board never breaks because you're not on it.
- Empty board (no active players in that track yet) → top-N is an empty list, my-rank `null`, still **200**.

| Outcome | HTTP |
|---|---|
| Any request (valid track) | **200 OK** + `{ topN, myRank }` (`myRank` may be `null`) |

---

## Status-code conventions (whole API)

| Code | Meaning here |
|---|---|
| **200** | Successful read (including "empty/null" normal states) |
| **201** | Resource created (register, enrollment, check-in) |
| **401** | Auth failure (login) |
| **404** | Named resource doesn't exist (track detail) |
| **409** | Conflict / wrong state (email or name taken, already active, already checked in, no active enrollment to check into) |

---

## Deferred to the service layer (Doc 07 — next)

The controllers hand these off; they are **service** responsibilities to be designed next:
- Rest-weekday → `day_number` **expansion**.
- The internals of every **transaction** (enrollment create; check-in write).
- Check-in **schedule guards**, **day-status collapse**, and **`ALL` sub-task resolution**.
- The derived **computations**: current/best streak, the cheat-window `COUNT(off)`, and the shared **rank** computation (dashboard + leaderboard).
- **JWT minting** + password hashing/compare (bcrypt).

## Resolved open item (Doc 03)

`phase_rule.rest_cap` — **KEPT (decision 2026-09-15).** With the rest cap moved to weekday-count, v1 no longer reads this per-phase column, but it is retained for Model B / future rulesets that may use per-phase rest rules. Forward-compatibility over cleanup.

---

## Next layer

**Service** — the core business logic: the transactions, the rest expansion, the check-in resolution machine (guards + collapse), and the derived streak/cheat/rank computations. This is where the "real work" the controllers delegate finally gets designed.
