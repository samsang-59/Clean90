# Execution Camp — Doc 04: Router Layer (API Surface)

*Status: LOCKED (2026-09-13). The v1 HTTP surface — every endpoint, its method, path, auth level, and job. Designed resource by resource on top of the locked schema (Doc 03). This layer draws the API **surface** only: it does not define request validation (validators), business logic (controller/service), or DB access (repository).*

---

## Conventions (binding across the whole API)

- **Version prefix:** every route lives under `/api/v1/...` — so v2 can introduce `/api/v2/...` without breaking v1 clients. Serves the Doc 01 forward-compatibility directive.
- **Plural collection names:** collections are plural (`/tracks`, `/enrollments`, `/checkins`). Singleton/computed views are singular (`/dashboard`).
- **Parameterized routes over hardcoded ones:** one `:param` route per resource kind, never one literal route per data row. New data values (e.g. a v2 track) need zero new routes.
- **Protected = requires a valid JWT.** Public = reachable without a token.
- **Server-derived, never client-supplied:** identity (which user) comes from the token; "which day" comes from the calendar. The client never sends `user_id`, `enrollment_id`, or `day_number` for its own actions.

---

## The v1 API surface

### Auth — public
The doorway that *issues* tokens, so it cannot itself be locked (a login that required a token would be a door whose key is inside the room). Registration and login are distinct operations, so they are distinct routes — not one catch-all.

| Method | Path | Job |
|---|---|---|
| `POST` | `/api/v1/auth/register` | Create a new account (username + password + display_name) |
| `POST` | `/api/v1/auth/login` | Verify credentials, return a JWT |

### Tracks — public
Reference data (the 5 fixed tracks) for the challenge picker. One list route + one parameterized detail route (no hardcoded per-track routes).

| Method | Path | Job |
|---|---|---|
| `GET` | `/api/v1/tracks` | List all tracks (feeds the picker screen) |
| `GET` | `/api/v1/tracks/:name` | One track's detail page (opened when a track is tapped) |

`:name` (e.g. `no_sugar`) chosen over `:id` — readable, and `name` is already unique in the `track` table.

### Enrollments — protected
Starting and reading a run. Own current run is fetched via `/me` (server finds the caller's active enrollment from the token), so the client never needs to know its own enrollment id.

| Method | Path | Job |
|---|---|---|
| `POST` | `/api/v1/enrollments` | Start a challenge (create enrollment; pre-schedule rest days) |
| `GET` | `/api/v1/enrollments/me` | Get the caller's active run |

*v2, reserved (NOT built in v1):* `GET /api/v1/enrollments/:id` — read-only "view another player's run" (the social profile-page idea). Purely additive later; no v1 restructuring needed. Kept out of v1 because other-player profiles are a Doc 01 v2 feature.

### Check-ins — protected
The daily mechanic. The body carries only the **result** (`clean`/`off`/`rest`, plus per-task detail for an `ALL` run). The server derives the enrollment (from the token) and `day_number` (from the calendar: `today − start_date + 1`). A second check-in the same day is blocked by `UNIQUE(enrollment_id, day_number)` and must return a clean conflict, not a raw DB error.

| Method | Path | Job |
|---|---|---|
| `POST` | `/api/v1/checkins` | Submit today's result |

No `GET` in v1 — history / calendar view is a Doc 01 v2 feature.

### Dashboard — protected
A **singleton computed view**, not a stored collection — hence singular. Chosen as a **dedicated composed endpoint** (over folding into `/enrollments/me`) because it aggregates data from two sources — enrollment-derived stats **and** leaderboard rank — into one screen-ready response, so the client paints the whole home screen in a single call.

| Method | Path | Job |
|---|---|---|
| `GET` | `/api/v1/dashboard` | Composed home screen: current phase, day, cheat days left, streak, and rank |

### Leaderboard — protected
Global, **per track** — so the track is an explicit parameter, letting any of the 5 boards be viewed (the caller's own track is just the value the client passes most often). Response is shaped **top-N + my-rank**: return the top slice plus the caller's own rank/position, so the board scales to thousands of players without ever shipping the whole list. The "my rank" piece is the same computation the dashboard's rank uses — shared, not duplicated.

| Method | Path | Job |
|---|---|---|
| `GET` | `/api/v1/leaderboard/:track` | Top-N of that track + the caller's own rank |

*(Left protected for v1. A public leaderboard could later serve growth/brand — a purely additive change.)*

---

## Cross-cutting (not routes — flagged here for the layers that follow)

- **Auth middleware:** a JWT-checking guard sits in front of every protected route and runs before its controller. It is middleware, not an endpoint, so it is wired onto the protected resources rather than living in the auth route list.
- **Ownership (authorization ≠ authentication):** protected only proves *you are logged in*. Any route that touches a specific user's data (enrollment reads, check-in writes) must also confirm the row belongs to the token's user — else a logged-in user could reach another user's data via a guessable id. This check is controller-layer logic; noted here because the router shape is what creates the need.

---

## Full surface at a glance

| Resource | Method | Path | Auth |
|---|---|---|---|
| Auth | POST | `/api/v1/auth/register` | public |
| Auth | POST | `/api/v1/auth/login` | public |
| Tracks | GET | `/api/v1/tracks` | public |
| Tracks | GET | `/api/v1/tracks/:name` | public |
| Enrollments | POST | `/api/v1/enrollments` | protected |
| Enrollments | GET | `/api/v1/enrollments/me` | protected |
| Check-ins | POST | `/api/v1/checkins` | protected |
| Dashboard | GET | `/api/v1/dashboard` | protected |
| Leaderboard | GET | `/api/v1/leaderboard/:track` | protected |

*Reserved for v2 (not built): `GET /api/v1/enrollments/:id` (other-player profile view).*

---

## Next layer

**Validators** (Zod) — the strict boundary schemas for each route's input: what every request body and path/query param must contain, and what gets rejected before any controller runs (Doc 02's "nothing malformed gets past the edge" discipline).
