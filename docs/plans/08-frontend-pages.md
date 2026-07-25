# Execution Camp — 08 Frontend Page Designs

> ⚠️ **PRELIMINARY DRAFT.** Per our workflow, frontend planning is **finalized after the backend is fully implemented and API-tested** (building the API often refines the UI). Treat this as an early sketch; we revisit and lock it before the frontend build (Phase 5).
>
> Per-screen UI spec (CleanPlates' `phasewise_plan/` equivalent). For each page: route, access, purpose, components, interactive elements, local state, and the API calls it makes (from `04-routes.md`). When we build, this makes each page assembly, not invention.
>
> **State ownership:** `AuthContext` holds the JWT + current user globally. Each page owns its own view state. There's no big global store — the app is small.

---

## Shared shell

- **`AuthContext`** — `{ user, token, login(), register(), logout() }`. Persists `token` in localStorage; on app load, if a token exists, calls `GET /auth/me` to restore `user`. Exposes an auth-aware fetch (attaches the Bearer header) used by `lib/api.js`.
- **`ProtectedRoute`** — wraps auth-only pages: if no `user`, redirect to `/login`.
- **`Nav`** — top bar: app name, links (Dashboard, Leaderboard), and a logout button. Hidden on login/register.
- **Routes** (`App.jsx`): `/login`, `/register` (public); `/` Dashboard-or-Enroll, `/leaderboard` (protected).

---

## Page 1 — Register  (`/register`, public)
**Purpose:** create an account.

**Components:** app logo, `RegisterForm` (display name, email, password inputs), submit button, "already have an account? Log in" link, error toast.

**Interactive elements**
| Element | Action |
|---|---|
| `btn-register` | validate locally → `AuthContext.register()` → on success store token, go to `/` |
| `link-login` | navigate to `/login` |

**State:** `{ displayName, email, password, submitting }`.
**API:** `POST /auth/register` (via `api.register`). Errors: `409 EMAIL_TAKEN` → "that email is taken"; `400` → field messages.

## Page 2 — Login  (`/login`, public)
**Purpose:** sign in.

**Components:** logo, `LoginForm` (email, password), submit, "no account? Register" link, error toast.

**Interactive elements**
| Element | Action |
|---|---|
| `btn-login` | `AuthContext.login()` → store token → go to `/` |
| `link-register` | navigate to `/register` |

**State:** `{ email, password, submitting }`.
**API:** `POST /auth/login`. Error: `401` → "invalid email or password."

## Page 3 — Enroll  (`/`, protected — shown when the user has **no active run**)
**Purpose:** pick a challenge and start.

**Components:** heading; four `TrackCard`s (from `constants.TRACKS`); when a workout-bearing track is selected, a `RoutineChoice` (guided/own) and a `RestDayPicker` (weekday chips, max `MAX_REST_DAYS`); a "Start challenge" button. If in cooldown, a `CooldownBanner` instead of the cards.

**Interactive elements**
| Element | Action |
|---|---|
| `TrackCard` (×4) | select a track; if `workout`/`all`, reveal routine + rest-day pickers |
| `RestDayPicker` chips | toggle up to 2 weekdays (3rd is disabled) |
| `btn-start` | `api.enroll({ track, routineMode?, restDays? })` → go to Dashboard |

**State:** `{ selectedTrack, routineMode, restDays[] }`.
**API:** `GET /tracks` (options), `POST /enrollments`. Errors: `403 IN_COOLDOWN` → show `CooldownBanner` with the date; `409 ACTIVE_EXISTS` → refetch and show Dashboard.

## Page 4 — Dashboard  (`/`, protected — shown when the user **has an active run**)
**Purpose:** the daily home — see progress and check in.

**Components**
- `PhaseProgress` — phase (x/9), day (x/90), a progress bar, `daysLeft`.
- `GraceMeter` — per task: `used / budget` (one meter for single tracks, three for ALL).
- `StreakBadge` — current streak; `StandingBadge` — leaderboard standing.
- `CheckInWidget` — today's action per task: mark `done`/`off` (+ optional note). For a workout rest day, shows "Rest day 😴" instead of a prompt.
- `HistoryStrip` / calendar — recent days colored green/red/grey.
- On elimination: an `EliminatedState` with the `cooldownUntil` date and a "back in N days" message.

**Interactive elements**
| Element | Action |
|---|---|
| `btn-checkin-done` / `btn-checkin-off` (per task) | `api.checkin({ task, status })` → update state from response; if `eliminated` → show `EliminatedState` |
| `link-leaderboard` | go to `/leaderboard` |

**State:** `{ enrollment, checkins, submittingTask }` (enrollment + checkins loaded on mount).
**API:** `GET /enrollments/me`, `GET /checkins/me`, `POST /checkins`. If `/enrollments/me` returns `{ cooldownUntil }` → render `CooldownBanner`; if `null` → render the Enroll page.

## Page 5 — Leaderboard  (`/leaderboard`, protected)
**Purpose:** see the rankings for a track.

**Components:** `TrackTabs` (No Sugar / No Junk / Workout / ALL); `LeaderboardTable` (rank, name, standing, phase, day); eliminated rows shown greyed with a "frozen" tag; the current user's row highlighted; pager.

**Interactive elements**
| Element | Action |
|---|---|
| `TrackTab` | switch board → `api.leaderboard({ track })` |
| pager | next/prev page |

**State:** `{ track, rows, page }` (default `track` = the user's current run's track).
**API:** `GET /leaderboard?track=&page=&size=`.

---

## Global UX states (design once, reuse)
- **Loading:** skeletons on the dashboard and leaderboard while fetching.
- **Empty:** no active run → Enroll page; empty leaderboard → "be the first."
- **Error:** toast with the backend's message; on `401` anywhere → `logout()` + redirect to `/login`.
- **Cooldown:** a persistent banner with the return date wherever an action would otherwise be.
- **Mobile-friendly:** all pages usable at phone width (wrap-ready per `01 §5`).

---

## Data-flow summary (who calls what)
```
App load        → AuthContext → GET /auth/me (restore session)
Register/Login  → POST /auth/register | /auth/login → store token
Enroll page     → GET /tracks; POST /enrollments
Dashboard       → GET /enrollments/me; GET /checkins/me; POST /checkins
Leaderboard     → GET /leaderboard?track=
```

---

*Next (final plan artifact): `09-api-testing-plan.md` — the round-by-round test cases (valid / bad input / unauthorized) with expected status codes, run after each backend phase.*
