# Execution Camp — 05 Schemas (validation contracts)

> Sixth planning doc: the exact **zod** schema for every request body/query in `04-routes.md`, plus the response shapes the frontend can rely on. Validate at the top of every handler → failure returns `400 { error:'Invalid input', details }`. Enums reference `02-models.md §1`.

---

## Shared enums (zod)

```
TRACK   = z.enum(['no_sugar','no_junk','workout','all'])
TASK    = z.enum(['no_sugar','no_junk','workout'])
STATUS  = z.enum(['done','off'])            // user-submittable; 'rest' is system-only (rollover)
ROUTINE = z.enum(['guided','own'])
WEEKDAY = z.enum(['sun','mon','tue','wed','thu','fri','sat'])
```

## Request schemas

### `registerInput` — POST /auth/register
```
{
  email:       z.string().email().max(200),
  password:    z.string().min(8).max(200),
  displayName: z.string().trim().min(1).max(60),
}
```
Handler also lowercases `email` before use.

### `loginInput` — POST /auth/login
```
{ email: z.string().email().max(200), password: z.string().min(1).max(200) }
```

### `enrollInput` — POST /enrollments
```
{
  track:       TRACK,
  routineMode: ROUTINE.optional(),                 // only for workout/all
  restDays:    z.array(WEEKDAY).max(2).optional(),  // only for workout/all
}
.refine(needsRoutine)   // if track ∈ {workout, all} → routineMode REQUIRED
.refine(noExtrasForFood) // if track ∈ {no_sugar, no_junk} → routineMode & restDays must be absent
.refine(uniqueRestDays)  // restDays has no duplicates
```
- `restDays` capped at **2** (matches `MAX_REST_DAYS`); the handler stores them as a comma string, or `null` for food tracks / none.

### `checkinInput` — POST /checkins
```
{
  task:   TASK,
  status: STATUS,                       // done | off  (rest is never user-sent)
  note:   z.string().max(500).optional(),
}
```
- The handler additionally checks `task ∈ tasksForTrack(activeRun.track)` (a business rule, not expressible in the schema alone) → `400` if not.

### `leaderboardQuery` — GET /leaderboard  (query params)
```
{
  track: TRACK,
  page:  z.coerce.number().int().min(1).default(1),
  size:  z.coerce.number().int().min(1).max(100).default(50),
}
```
`z.coerce` because query params arrive as strings.

## Response shapes (what the frontend can rely on)

### `UserSafe`
```
{ id, email, displayName, createdAt }        // NEVER password_hash
```

### `EnrollmentState` (GET /enrollments/me, and returned by enroll/checkin)
```
{
  id, track, status, routineMode, restDays,   // restDays as array
  startDate, currentDay, currentPhase,         // currentPhase derived
  currentStreak,
  grace: { <task>: { used, budget, left } },   // per task (one key, or three for ALL)
  daysLeft, complianceRate, standing,
  cooldownUntil,                               // present when eliminated
  eliminated: boolean,
}
```

### `Checkin`
```
{ id, dayNumber, date, task, status, source, note }   // status ∈ done|off|rest
```

### `LeaderboardRow`
```
{ rank, displayName, standing, currentPhase, currentDay, status, frozen }
```

## Cross-cutting

- Every schema is **strict enough to reject junk** (length caps, enums) but **lenient on optionals** so the same shapes serve create + partial cases.
- Business rules that a schema *can't* express (task-belongs-to-track, one-active-enrollment, cooldown) are enforced in the controller and return the coded errors from `04-routes.md`.
- Response bodies never include secrets (`password_hash`) or raw internal columns beyond what's listed.

---

*Next: `06-phase-wise-plan.md` (ordered build phases + exit checks) and `07-project-structure.md`, then the per-page design docs and the API testing plan.*
