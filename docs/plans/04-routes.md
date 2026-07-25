# Execution Camp — 04 Routes (the API surface)

> Fifth planning doc: every endpoint — method, path, auth, the controller it calls, success code, and the errors it can return. This whole list is the backend's contract. Built on `03-controllers.md`; validated by `05-schemas.md`.
>
> **Conventions:** all paths are under `/api/v1` (versioned so future breaking changes ship as `/api/v2` without breaking published mobile apps). `Auth = yes` means `requireAuth` (a valid `Authorization: Bearer <jwt>`); `no` means public. Bodies/queries are validated by the named schema in `05-schemas.md` → failure = `400`. All errors are JSON `{ error, code? }` from the central handler.

---

## Endpoint table

| Method | Path | Auth | Controller fn | Body / Query | Success | Errors |
|---|---|---|---|---|---|---|
| GET | `/api/v1/health` | no | — | — | 200 `{ ok:true }` | — |
| POST | `/api/v1/auth/register` | no | `register` | `registerInput` | 201 `{ token, user }` | 400, 409 `EMAIL_TAKEN` |
| POST | `/api/v1/auth/login` | no | `login` | `loginInput` | 200 `{ token, user }` | 400, 401 |
| GET | `/api/v1/auth/me` | yes | `me` | — | 200 `{ user }` | 401 |
| GET | `/api/v1/tracks` | no | `listTracks` | — | 200 `{ tracks, phases }` | — |
| POST | `/api/v1/enrollments` | yes | `enroll` | `enrollInput` | 201 `Enrollment` | 400, 401, 403 `IN_COOLDOWN`, 409 `ACTIVE_EXISTS` |
| GET | `/api/v1/enrollments/me` | yes | `getMyEnrollment` | — | 200 `EnrollmentState \| { cooldownUntil } \| null` | 401 |
| POST | `/api/v1/checkins` | yes | `submitCheckin` | `checkinInput` | 200 `{ checkin, enrollment }` | 400, 401, 404 `NO_ACTIVE_ENROLLMENT` |
| GET | `/api/v1/checkins/me` | yes | `getCheckins` | — | 200 `Checkin[]` | 401, 404 |
| GET | `/api/v1/leaderboard` | yes | `getLeaderboard` | `leaderboardQuery` | 200 `LeaderboardRow[]` | 400, 401 |

## Notes

- **Router mounting** (in `index.js`): `/api/v1/auth` → `routes/auth.js`, `/api/v1/tracks` → `tracks.js`, `/api/v1/enrollments` → `enrollments.js`, `/api/v1/checkins` → `checkins.js`, `/api/v1/leaderboard` → `leaderboard.js`. Plus `GET /api/v1/health` inline.
- **No `restart` endpoint** — restarting after cooldown is just `POST /api/v1/enrollments` again (03-controllers §3).
- **`submitCheckin` returns 200**, not 201 — it upserts the day's state rather than creating a fresh resource each call.
- **Ownership** is implicit: `/enrollments/me` and `/checkins/me` operate on `req.user`'s own active run only; there are no `/:id` routes that could touch another user's data in v1.
- **Leaderboard is read-only and cross-user** — it requires auth (to view) but has no ownership check by design.

---

*Ne