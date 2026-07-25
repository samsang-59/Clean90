# Execution Camp — v1 Scope vs Future (single-page reference)

> A consolidated checklist of exactly what v1 includes and what's deliberately deferred — features **and** technical choices. Pulled from `00-requirement-analysis.md` and `01-architecture-decisions.md` (those remain the detailed source of truth; this is the quick map).

---

## A. Product features

### ✅ In v1

| # | Feature | Notes |
|---|---|---|
| 1 | **Accounts** — register, login, stay signed in | JWT; session restored on reload via `/auth/me` |
| 2 | **Four enrollment options** | No Sugar, No Junk, Workout, **ALL** (hardcore) |
| 3 | **One active enrollment at a time** | Restart after cooldown starts fresh |
| 4 | **90-day journey** | 9 phases × 10 days |
| 5 | **Shrinking grace budget** | Per phase: 5→4→3→2→1→0→0→0→0; resets each phase |
| 6 | **Workout routine choice** | **Guided** (app routine, intensifies) or **own** routine |
| 6b | **Rest days (Workout/ALL)** | Pick up to 2 fixed weekly rest weekdays; workout not expected then (`rest` = neutral, no grace cost, streak unbroken) |
| 7 | **ALL / hardcore mode** | 3 tasks in parallel on one clock; **per-task grace**; breaching any one task eliminates; a compliant day = all 3 done |
| 8 | **Daily check-in** | `done`/`off`; single track = 1/day, ALL = 3/day (one per task) |
| 9 | **Auto-off on no check-in** | Missing a day (per task) auto-marks `off` at rollover |
| 10 | **Daily rollover engine** | Advances day/phase, auto-offs, checks elimination/completion; idempotent; runs via node-cron |
| 11 | **Elimination** | Exceed the phase's grace budget (per task in ALL) → out |
| 12 | **14-day cooldown + restart** | Locked out 14 days, then restart Phase 1 Day 1 |
| 13 | **Leaderboards (4, one per track)** | No Sugar / No Junk / Workout / ALL, each separate |
| 14 | **Current-run standing score** | compliance% ×1.0 + phase ×8 + streak ×1.5; live/rolling |
| 15 | **Freeze-and-slide for eliminated runs** | Stay visible, frozen, slide as others climb; climb back after cooldown |
| 16 | **Dashboard** | Current phase/day, grace left, streak, status, check-in widget |
| 17 | **Self-report verification** | Honor system; check-in modeled to accept proof later |

### 🔮 Future scope (not in v1)

| Feature | Why deferred |
|---|---|
| **Weekend contest engine** (LeetCode-style scored events + contest leaderboard) | Heaviest, least-defined; leaderboard alone delivers competition in v1 |
| **Proof upload / review** (photo/note verification) | Adds storage + review; honor system is enough to prove the engine |
| **Synchronized cohorts / batches** (fixed start dates, "wait for next batch") | Batch scheduling complexity; rolling enrollment ships faster |
| **Deep Work & Communication tracks** | Same engine, new content — add after the core is proven |
| **Seasonal leaderboard resets** | Only matters at large scale; live standings don't need it |
| **Founder's new feature (TBD)** | To be specified later |
| **Notifications / reminders** | Needs push/email infra |
| **Social / follow / friends** | Out of core loop for v1 |
| **Payments / subscriptions** | Not needed to validate the idea |
| **Flexible rest-day quota** (spend N rest tokens on any day) | v1 uses fixed weekly rest weekdays; a flexible quota needs per-week tracking |
| **Multiple plan durations** (30 / 60 / 90 / 180 days) | v1 is a single **90-day** plan. Engine is close (add `duration_days`), but variable lengths re-open the grace curve and fragment the leaderboard (per track × duration) — needs a normalized standing first |
| **Custom track combinations** (e.g. No Sugar + No Junk, without full ALL) | Engine already supports any task-set; deferred because it fragments the leaderboard (up to 7 boards) — revisit at higher user volume |
| **Multiple simultaneous separate tracks** | ALL covers "do everything"; parallel independent runs = later |
| **Per-user timezones** | v1 uses one server timezone (audience is region-local) |

---

## B. Technical / engineering

### ✅ In v1 — stack

| Area | Choice |
|---|---|
| Backend runtime | Node.js, ES modules |
| Web framework | Express |
| Database | SQLite (built-in `node:sqlite`), WAL + `foreign_keys=ON` |
| Auth | JWT **access token only** (`jsonwebtoken`), 7-day expiry |
| Password hashing | `bcryptjs` (pure JS) |
| Validation | `zod`, one schema per endpoint |
| Scheduled jobs | `node-cron`, one daily rollover |
| Timezone | Single server TZ (Asia/Kolkata) |
| Frontend | React + Vite |
| Routing | `react-router-dom` |
| Styling | Tailwind CSS |
| Frontend state | Plain React state + one `AuthContext` |
| Dev wiring | Vite proxy `/api` → backend |
| API base URL | **Configurable** (wrap-ready for future mobile) |
| Secrets | Backend `.env` only |

### ✅ In v1 — cross-cutting rules & practices

- Validate every request body at the boundary (zod) → 400 on failure.
- Uniform error contract: `Error` with `.status`/`.code` → one central handler → frontend reads `.code`.
- `requireAuth` on protected routes; only register/login/health are public.
- Ownership checks — users touch only their own enrollment/check-ins.
- Derived values (phase, day, grace, status, standing) computed server-side, never sent by client.
- Server-authoritative time for day boundaries, elimination, cooldown.
- Idempotent daily rollover (`last_rollover_date` guard).
- Passwords never returned in any response.
- Responsive, mobile-friendly UI from the start.
- **Testing:** round-based API testing (happy path / bad input / unauthorized) with per-round reports, plus a few unit tests for the phase math and rollover engine.

### 🔮 Future scope — technical

| Item | Why deferred / when it returns |
|---|---|
| **Refresh tokens** | UX nicety; 7-day access token is enough for v1 |
| **Password reset + email service** | Needs SMTP; becomes important once real strangers use it (public/mobile) |
| **Email verification** | Same — public launch concern |
| **Formal DB migrations** | Needed once there's real data you can't wipe (hosted DB) |
| **Postgres** | Only for real multi-user scale; SQLite is fine for v1 |
| **Public hosting / deployment** | Required to make it public or to power a mobile app |
| **Hosted DB + backups** | Comes with public deployment |
| **Redis / job queue (ARQ-style)** | Only if the daily job grows beyond a single cron |
| **Rate limiting, structured logging, monitoring** | Production hardening |
| **Deeper automated test suite (CI, e2e)** | Beyond v1's API rounds + engine unit tests |

---

## C. Mobile / Play Store (optional, post-web)

Not part of the core v1 build — an **optional follow-on** once the web app is deployed (realistically post-placement).

- **Route:** Capacitor wraps the existing React build into an Android app (no rewrite).
- **Effort:** ~4–7 focused days first time (or ~3–4 if backend already deployed) + Google review wait.
- **Pulls into scope when pursued:** public hosting, hosted Postgres + migrations, password reset + email, Play Store account + privacy policy + listing.
- **Already baked in now so it's painless later:** configurable API base URL + responsive UI.

---

*Detailed rationale for every line lives in `00-requirement-analysis.md` (product) and `01-architecture-decisions.md` (technical). Update those first if a decision changes, then reflect it here.*
