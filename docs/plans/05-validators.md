# Execution Camp — Doc 05: Validators (Boundary Layer)

*Status: LOCKED (2026-09-13). The Zod boundary schemas for every input-carrying route. Designed on top of the router (Doc 04). This layer enforces **input shape only** — it does not perform business logic, DB lookups, or authorization (those are controller/service).*

---

## What a validator is (and isn't)

A validator is the **strict boundary guard** (Doc 02: "nothing malformed gets past the edge"). It checks **shape only**: presence, type, format, length, enum membership, array length. It runs *before* any controller.

It explicitly does **not**:
- Check **uniqueness** ("is this email/display_name already taken") — that needs a DB lookup → controller/service.
- Check **authorization / ownership** — that needs the token + the row → controller.
- Apply **domain rules** that need other data (e.g. "does this rest schedule fit the cap given `start_date`") — though where a rule reduces to a static shape check, it *can* live here (see enrollment rest cap).

**Cross-cutting habits (all validators):**
- `.strict()` — reject unknown/extra fields, so a request can't smuggle in fields we didn't expect.
- **Query params arrive as strings** (`?limit=50` → `"50"`), so query validators must **coerce** to number/int (`z.coerce.number().int()`) before range checks. JSON bodies carry native types and need no coercion.

---

## Which routes need a validator

Input-carrying routes only:

| Route | Input |
|---|---|
| `POST /auth/register` | body |
| `POST /auth/login` | body |
| `POST /enrollments` | body |
| `POST /checkins` | body |
| `GET /leaderboard/:track` | path param + query |

`GET /tracks`, `GET /tracks/:name`, `GET /enrollments/me`, `GET /dashboard` carry no meaningful input beyond an already-validated param or the token — nothing to validate.

---

## Register — `POST /api/v1/auth/register`

| field | rule |
|---|---|
| `email` | required, valid email format |
| `username` | **optional** (the user's real/full name; **not unique**) |
| `password` | required, **min 8 chars** |
| `display_name` | required, length **3–30** |

Uniqueness of `email` and `display_name` is enforced by the DB unique indexes + a controller pre-check — **not** here.

## Login — `POST /api/v1/auth/login`

| field | rule |
|---|---|
| `email` | required, valid email format |
| `password` | required, **non-empty** (deliberately **not** min-8) |

Login is *verification*, not policy-setting — so it does not re-enforce the password policy, and it must not emit field-level hints. On any auth failure the controller returns a single **generic** `"invalid email or password"` — never distinguishing "no such email" from "wrong password" — to prevent **email enumeration** (an attacker probing which emails are registered).

## Enrollment — `POST /api/v1/enrollments`

Body carries **only** `track` + the rest schedule. Everything else is **server-derived** and must not be accepted from the client: `user_id` (token), `ruleset_id` (v1 = `standard_90`), `attempt_number` (server counts prior attempts), `start_date` (server = today), `status` (server = `active`). Accepting any of these would let a client backdate a start, fake an attempt, or pin an old ruleset — all invariant-breakers.

- `track` — required, **enum** `no_sugar | no_junk | workout | deep_work | ALL`.
- **rest schedule** — weekday-based, shape depends on `track`:
  - `no_sugar` / `no_junk` → **no rest field** permitted (reject if present).
  - `workout` *or* `deep_work` → one list of weekdays for that task: each `monday…sunday` (enum), **≤ 3**, no duplicates.
  - `ALL` → **two independent** weekday lists (`workout`, `deep_work`), each enum'd, **≤ 3**, no duplicates; sugar/junk get no rest.

The **≤3 cap is a static array-length check**, so it lives here in the validator. The **service layer** then does the one non-shape job: expand the chosen weekdays into concrete `rest_day` (`day_number`) rows using `start_date`.

## Check-in — `POST /api/v1/checkins`

Server derives `day_number` (calendar) and enrollment (token), so the body carries **only the result**. The client can **never** submit `rest` — rest comes solely from the pre-scheduled schedule (closing the escape hatch: a user cannot declare rest to dodge a cheat).

- **Single track:** `status` — required, **enum `clean | off`**.
- **`ALL`:** `sugar` — required `clean`/`off`; `junk` — required `clean`/`off`; `workout` — **optional** `clean`/`off`; `deep_work` — **optional** `clean`/`off`. (The UI shows only the action tasks that are "live" today per the rest schedule, plus sugar/junk always.)

**Controller/service guards this validator does NOT do** (they need the schedule):
- Omitted action task → re-check schedule: scheduled rest today → write `rest`; **not** a rest day and omitted → **reject** (can't skip logging an `off` by omission).
- Present but actually a scheduled rest day → write `rest`, ignore the submitted value (rest always wins from the schedule).
- Day-status collapse (Doc 03): any required task `off` → whole day `off`; all clean → `clean`.
- No-show on a non-rest day → `off` (never `rest`).

## Leaderboard — `GET /api/v1/leaderboard/:track`

| input | rule |
|---|---|
| `:track` (path) | **enum** of the 5 track names; reject anything else |
| `limit` (query) | optional int, **coerced**, **min 1, max 100, default 50** |
| `page` (query) | optional int, **coerced**, **min 1, default 1** |

Offset paging (`page`) chosen over cursor for v1 simplicity — the leaderboard response is top-N + my-rank, so deep paging is rare. Cursor paging is a v2 upgrade if live-list repeat/skip becomes a real problem.

---

## Next layer

**Controllers** — where the deferred logic lands: ownership checks, the generic login failure, the rest-schedule expansion call, the check-in schedule guards, the day-status collapse, and the "already checked in today" conflict.
