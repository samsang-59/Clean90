# Execution Camp — Schema Walkthroughs (deep, concrete)

> Companion to `05-schemas.md`. A schema is the **bouncer at the door**: before the controller runs, zod checks the incoming JSON against the rules and, if anything's wrong, rejects it with `400 { error:'Invalid input', details }` — the controller never even sees bad data. This file shows, for each schema, **what passes ✅ and what bounces ❌**, with the exact reason. Same cast: Riya (No Sugar), Arjun (ALL).
>
> Read a schema in `05-schemas.md`, then read its examples here.

---

## Why validate at all? (read once)
Two payoffs: **safety** (a controller can trust its input — no "what if password is a number?" guards everywhere) and **clear errors** (the user gets "password too short," not a 500 crash three functions deep). Rule of thumb from `01 §2`: *validate → authorize → act.* The schema is the "validate" step.

There are two kinds of rejection:
- **Schema rejection** → `400 Invalid input` (shape/type/length/enum is wrong). This file is mostly about these.
- **Business-rule rejection** → a *coded* error like `409 ACTIVE_EXISTS` (the shape was fine, but a rule about *state* failed). These live in the controller, not the schema — noted where relevant.

---

## 1. `registerInput` — POST /auth/register
Rules: `email` is an email (≤200), `password` is 8–200 chars, `displayName` is 1–60 (trimmed).

✅ **Passes**
```json
{ "email": "riya@x.com", "password": "secret123", "displayName": "Riya" }
```

❌ **Bounces**
```json
{ "email": "riya-at-x", "password": "secret123", "displayName": "Riya" }
```
→ `400` `details.email: ["Invalid email"]` — no `@`, not an email.
```json
{ "email": "riya@x.com", "password": "123", "displayName": "Riya" }
```
→ `400` `details.password: ["String must contain at least 8 character(s)"]`.
```json
{ "email": "riya@x.com", "password": "secret123", "displayName": "" }
```
→ `400` `details.displayName: ["String must contain at least 1 character(s)"]`.

Note: the schema checks the *shape* (is it a valid-looking email). Whether that email is **already taken** is a *state* question → the controller answers with `409 EMAIL_TAKEN`, not the schema.

---

## 2. `loginInput` — POST /auth/login
Rules: `email` is an email; `password` is a non-empty string (no min-8 here — you're matching an existing password, not creating one).

✅ `{ "email": "riya@x.com", "password": "secret123" }`
❌ `{ "email": "riya@x.com" }` → `400` `details.password: ["Required"]` (missing field).

Whether the password is *correct* isn't the schema's job — a wrong password is `401` from the controller. The schema only asks "did you send a password at all?"

---

## 3. `enrollInput` — POST /enrollments  (the interesting one)
Rules: `track` ∈ the four; `routineMode` optional (`guided`/`own`); `restDays` optional (array of weekdays, max 2). Then three **`.refine`** cross-field rules that plain types can't express:
- **needsRoutine:** if `track` is `workout` or `all`, `routineMode` is **required**.
- **noExtrasForFood:** if `track` is `no_sugar`/`no_junk`, `routineMode` and `restDays` must be **absent**.
- **uniqueRestDays:** `restDays` has no duplicates.

✅ **Passes**
```json
{ "track": "no_sugar" }
```
(food track, no extras — good)
```json
{ "track": "all", "routineMode": "own", "restDays": ["sun"] }
```
(bundle needs a routine — provided; one rest day — fine)

❌ **Bounces**
```json
{ "track": "workout" }
```
→ `400` — **needsRoutine** fires: a workout run must say `guided` or `own`.
```json
{ "track": "no_sugar", "routineMode": "guided" }
```
→ `400` — **noExtrasForFood**: No Sugar has no routine; sending one is a mistake worth catching.
```json
{ "track": "all", "routineMode": "own", "restDays": ["sat","sun","mon"] }
```
→ `400` `details.restDays: ["Array must contain at most 2 element(s)"]` — the 2-rest-day cap.
```json
{ "track": "all", "routineMode": "own", "restDays": ["sun","sun"] }
```
→ `400` — **uniqueRestDays**: "sun" listed twice.
```json
{ "track": "banana" }
```
→ `400` `details.track` — not one of the four allowed values.

This schema is a great example of why `.refine` exists: "workout needs a routine" is a *relationship between fields*, not a fact about one field, so a plain `z.enum` can't catch it — but a refine can. And catching it here means the controller can assume a valid, coherent enrollment.

*(State rules still live in the controller: already have an active run → `409 ACTIVE_EXISTS`; in cooldown → `403 IN_COOLDOWN`. The schema can't know those — they depend on the database, not the payload.)*

---

## 4. `checkinInput` — POST /checkins
Rules: `task` ∈ `no_sugar|no_junk|workout`; `status` ∈ `done|off` (**not** `rest`); `note` optional (≤500).

✅ `{ "task": "no_sugar", "status": "done" }`
✅ `{ "task": "workout", "status": "off", "note": "traveling, skipped gym" }`

❌ `{ "task": "workout", "status": "rest" }`
→ `400` — **`rest` is deliberately not user-submittable.** Only the nightly rollover writes `rest` (for a rest weekday). If users could send `rest`, they'd cheat by marking any missed day as "rest." The schema is the guard that makes rest tamper-proof.
❌ `{ "task": "sleep", "status": "done" }` → `400` — `sleep` isn't a task.

**The business-rule layer:** even a schema-valid check-in can be wrong *for this user*. If Riya (No Sugar) sends `{ "task": "workout", "status": "done" }`, the shape is fine, but `workout` isn't part of her run — so the **controller** rejects it with `400` (via `tasksForTrack`). The schema guarantees "a valid task name"; the controller guarantees "a task *you're actually doing*." Two layers, two jobs.

---

## 5. `leaderboardQuery` — GET /leaderboard  (query params)
Rules: `track` ∈ the four; `page` int ≥ 1 (default 1); `size` int 1–100 (default 50). Uses **`z.coerce`** because query params always arrive as *strings*.

✅ `GET /leaderboard?track=no_sugar` → page defaults to 1, size to 50.
✅ `GET /leaderboard?track=all&page=2&size=20` → coerce turns `"2"`/`"20"` into numbers 2/20.

❌ `GET /leaderboard?track=all&page=0` → `400` — page must be ≥ 1.
❌ `GET /leaderboard?track=xyz` → `400` — not a valid track.
❌ `GET /leaderboard?track=all&size=500` → `400` — size capped at 100 (so nobody can ask for a giant page).

The `z.coerce` detail is easy to miss and a common bug source: without it, `page` would be the *string* `"2"`, and `"2" >= 1` comparisons/pagination math would misbehave. Coercion converts it to a real number first.

---

## The two-layer pattern (the takeaway)
Every endpoint is guarded twice:
1. **The schema** (this file) checks the *payload* — shape, types, lengths, enums, cross-field coherence. Fails → `400 Invalid input`.
2. **The controller** checks the *state* — is the email free, do you have an active run, is this task in your track, are you in cooldown. Fails → a *coded* error (`409`, `403`, `404`).

Schemas make the controller's job simple: by the time your code runs, the input is already guaranteed well-formed, so you only reason about *business* rules. That separation is exactly why the controllers in `03-controllers.md` read so cleanly.
