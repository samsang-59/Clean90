# Execution Camp — Route Walkthroughs (deep, concrete)

> Companion to `04-routes.md`. Where that doc lists the endpoints, this shows an **actual request going over the wire and the actual response coming back**, with real values — so you understand what the frontend sends and what it gets. Same characters: **Riya** (No Sugar) and **Arjun** (ALL).
>
> A route is just: **the browser sends an HTTP request → `requireAuth` (if needed) → the schema validates the body → the controller runs → JSON comes back.** These traces make that concrete.

---

## Mental model (read once)

Every call is `METHOD /path` with optional headers and a JSON body. Protected routes carry the login token in a header:
```
Authorization: Bearer eyJhbGciOi...   ← the JWT from login/register
```
Every response is a **status code** + a JSON body. Success codes: `200` (ok), `201` (created). Error codes: `400` (bad input), `401` (not logged in), `403` (forbidden), `404` (not found), `409` (conflict).

---

## 1. `GET /api/v1/health` — is the server alive?

**Request**
```
GET /api/v1/health
```
**Response** `200`
```json
{ "ok": true }
```
No auth, no body. This is what you (or a deploy script) hit to confirm the backend is up. It's the very first thing that works in Phase 1.

---

## 2. `POST /api/v1/auth/register` — Riya makes an account

**Request**
```
POST /api/v1/auth/register
Content-Type: application/json

{ "email": "riya@x.com", "password": "secret123", "displayName": "Riya" }
```
**What happens:** `registerInput` validates (email looks like an email, password ≥ 8 chars, name present) → controller lowercases the email, checks it's free, hashes the password, inserts the user, signs a JWT.

**Response** `201`
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": { "id": 1, "email": "riya@x.com", "displayName": "Riya", "createdAt": "2026-07-05 09:12:00" }
}
```
The frontend stores that `token` (localStorage) and sends it on every later request. Notice: **no password anywhere in the response.**

**Error variants**
- Email already used → `409` `{ "error": "Email already registered", "code": "EMAIL_TAKEN" }`
- Password too short → `400` `{ "error": "Invalid input", "details": { "password": ["String must contain at least 8 character(s)"] } }`

---

## 3. `POST /api/v1/auth/login` — Riya comes back tomorrow

**Request**
```
POST /api/v1/auth/login
{ "email": "riya@x.com", "password": "secret123" }
```
**Response** `200` — same shape as register: `{ token, user }` (a fresh token).

**Error:** wrong password *or* unknown email → `401` `{ "error": "Invalid email or password" }` (same message either way, so no one can probe which emails exist).

---

## 4. `GET /api/v1/auth/me` — "am I still logged in?"

The app reloads and wants to restore the session.

**Request**
```
GET /api/v1/auth/me
Authorization: Bearer eyJhbGci...
```
**What happens:** `requireAuth` decodes the token → `{ userId: 1 }` → loads user 1 → sets `req.user`.

**Response** `200`
```json
{ "user": { "id": 1, "email": "riya@x.com", "displayName": "Riya", "createdAt": "..." } }
```
**No/expired token** → `401`. That's the signal for the frontend to bounce you to the login page.

---

## 5. `GET /api/v1/tracks` — the enroll screen's options

**Request**
```
GET /api/v1/tracks
```
**Response** `200`
```json
{
  "tracks": [
    { "id": "no_sugar", "label": "No Sugar", "type": "abstinence", "needsRoutine": false },
    { "id": "no_junk",  "label": "No Junk",  "type": "abstinence", "needsRoutine": false },
    { "id": "workout",  "label": "Workout",  "type": "routine",    "needsRoutine": true },
    { "id": "all",      "label": "ALL (hardcore)", "type": "bundle", "needsRoutine": true }
  ],
  "phases": { "count": 9, "days": 10, "grace": { "1":5,"2":4,"3":3,"4":2,"5":1,"6":0,"7":0,"8":0,"9":0 } }
}
```
Public (no login needed) — it's just static config. The frontend draws four cards and the phase/grace info from this.

---

## 6. `POST /api/v1/enrollments` — Riya starts No Sugar

**Request**
```
POST /api/v1/enrollments
Authorization: Bearer <Riya's token>

{ "track": "no_sugar" }
```
**What happens:** validate track; No Sugar needs no routine → `routineMode`/`restDays` forced null; check she has no active run; check she's not in cooldown; insert the enrollment starting today at Phase 1, Day 1.

**Response** `201`
```json
{
  "id": 10, "track": "no_sugar", "status": "active", "routineMode": null, "restDays": [],
  "startDate": "2026-07-05", "currentDay": 1, "currentPhase": 1, "currentStreak": 0,
  "grace": { "no_sugar": { "used": 0, "budget": 5, "left": 5 } },
  "daysLeft": 89, "complianceRate": 100, "standing": 108, "eliminated": false
}
```
*(A fresh run shows 100% — no failed days yet. Once days finalize it's `compliantDays ÷ daysElapsed`; e.g. by day 8 with one slip Riya is 7/8 = 87.5%. The exact day-boundary counting gets nailed down and unit-tested during the build.)*

**Arjun's version (ALL + rest days):**
```
POST /api/v1/enrollments
Authorization: Bearer <Arjun's token>
{ "track": "all", "routineMode": "own", "restDays": ["sun"] }
```
→ `201` with `grace` having **three** keys (`no_sugar`, `no_junk`, `workout`), `routineMode: "own"`, `restDays: ["sun"]`.

**Error variants**
- Already has an active run → `409` `{ "error": "You already have an active challenge", "code": "ACTIVE_EXISTS" }`
- In cooldown → `403` `{ "error": "You're in cooldown", "code": "IN_COOLDOWN", "cooldownUntil": "2026-07-19" }`
- Picks `workout` but sends no `routineMode` → `400` (the schema's `.refine` rule).

---

## 7. `GET /api/v1/enrollments/me` — the dashboard's data

**Request**
```
GET /api/v1/enrollments/me
Authorization: Bearer <Riya's token>
```
**Response** `200` (day 8, one slip on day 5)
```json
{
  "id": 10, "track": "no_sugar", "status": "active",
  "currentDay": 8, "currentPhase": 1, "currentStreak": 3,
  "grace": { "no_sugar": { "used": 1, "budget": 5, "left": 4 } },
  "daysLeft": 82, "complianceRate": 87.5, "standing": 100, "eliminated": false
}
```
This one JSON payload is everything the dashboard renders — the phase ring, the grace meter, the streak, the standing.

**If she has no active run** but was recently eliminated → `200` with `{ "cooldownUntil": "2026-07-19" }` (UI shows the lockout). **Never enrolled** → `200` `null` (UI shows the enroll screen).

---

## 8. `POST /api/v1/checkins` — Riya logs today

**Request**
```
POST /api/v1/checkins
Authorization: Bearer <Riya's token>

{ "task": "no_sugar", "status": "done" }
```
**What happens:** load her active run; confirm `no_sugar` is one of her tasks; work out today's day number (8); upsert the check-in; recount grace; not over budget → just update streak.

**Response** `200`
```json
{
  "checkin": { "id": 55, "dayNumber": 8, "date": "2026-07-05", "task": "no_sugar", "status": "done", "source": "user", "note": null },
  "enrollment": { "currentDay": 8, "currentPhase": 1, "currentStreak": 4,
                  "grace": { "no_sugar": { "used": 1, "budget": 5, "left": 4 } },
                  "complianceRate": 87.5, "standing": 101.5, "eliminated": false }
}
```
The response bundles the saved check-in **and** the fresh enrollment state, so the dashboard updates in one round-trip.

**The elimination case** (Riya logs an over-budget cheat) → still `200`, but the enrollment comes back:
```json
{ "checkin": { "...": "status: off" },
  "enrollment": { "status": "eliminated", "eliminated": true, "cooldownUntil": "2026-07-19" } }
```
The UI reads `eliminated: true` and shows the elimination screen.

**Arjun (ALL)** sends three separate calls (one per task), e.g. `{ "task": "workout", "status": "done" }`. On his Sunday rest day he simply doesn't send the workout one — the nightly rollover marks it `rest`.

**Error:** sends `task: "no_junk"` while on the No Sugar track → `400` (that task isn't in his run). No active run → `404 NO_ACTIVE_ENROLLMENT`.

---

## 9. `GET /api/v1/checkins/me` — the history / calendar

**Request**
```
GET /api/v1/checkins/me
Authorization: Bearer <Riya's token>
```
**Response** `200`
```json
[
  { "dayNumber": 1, "date": "2026-06-28", "task": "no_sugar", "status": "done",  "source": "user" },
  { "dayNumber": 5, "date": "2026-07-02", "task": "no_sugar", "status": "off",   "source": "user" },
  { "dayNumber": 8, "date": "2026-07-05", "task": "no_sugar", "status": "done",  "source": "user" }
]
```
The calendar view paints each day green (`done`), red (`off`), or grey (`rest`). For Arjun each day has three rows.

---

## 10. `GET /api/v1/leaderboard?track=no_sugar` — the board

**Request**
```
GET /api/v1/leaderboard?track=no_sugar&page=1&size=50
Authorization: Bearer <any logged-in user>
```
**What happens:** gather every No Sugar run, compute each one's standing from its check-ins, sort descending, paginate.

**Response** `200`
```json
[
  { "rank": 1, "displayName": "Veteran V", "standing": 184.5, "currentPhase": 4, "currentDay": 40, "status": "active",     "frozen": false },
  { "rank": 2, "displayName": "Ex-user E", "standing": 138.0, "currentPhase": 3, "currentDay": 25, "status": "eliminated", "frozen": true  },
  { "rank": 3, "displayName": "Riya",      "standing": 100.0, "currentPhase": 1, "currentDay": 8,  "status": "active",     "frozen": false }
]
```
Riya sits at #3; the eliminated user is still listed but `frozen: true` (their standing won't move). Arjun isn't here — he's on `?track=all`, a **separate board**.

**Error:** `?track=banana` → `400` (not a valid track).

---

## The pattern across all routes
Every endpoint is the same shape: **(auth?) → validate body/query → controller does its one job → status + JSON.** The *thinking* lives in the controllers (traced in `FUNCTION-WALKTHROUGHS.md`); the routes are just the front door that maps a URL to a controller and shapes the response. Read this file next to `04-routes.md`: the table tells you the door exists; these traces show you what walks through it.
