# Execution Camp — Doc 01: Brainstorm & Requirements

*Status: LOCKED (2026-09-08). This is the product-level spec agreed in the brainstorm phase. Everything below drives the design phases that follow.*

*Amendment (2026-09-13, backend design phase): the account model in §6 changed — authentication is now **email + password** (an `email` field was added), `username` is redefined as an **optional, non-unique real/full name**, and `display_name` is the public leaderboard handle. See Doc 03 (user table) and Doc 05 (register/login validators) for the details.*

---

## 1. What it is

Execution Camp is a **gamified discipline app** — a competition against others, not a solo tracker. A user commits to a challenge and tries to survive 90 days of it while ranked against everyone else doing the same challenge. The competition layer is core to the product identity, not a nice-to-have.

## 2. Tracks (challenges a user can pick)

- `no_sugar` — avoid sugar
- `no_junk` — avoid junk food
- `workout` — do a workout
- `deep_work` — do focused work
- `ALL` — all four at once (`no_sugar` + `no_junk` + `workout` + `deep_work`), the hardcore track
- *(`communication` track — considered, not concrete. Parked.)*

**Clean meaning is per-track:** avoidance tracks (`no_sugar`, `no_junk`) → "clean" = you avoided it; action tracks (`workout`, `deep_work`) → "clean" = you did it. Important: the *stored* day-state does not change per track — the per-track difference is only the prompt/label shown to the user (presentation, not data).

## 3. Game structure

- **90 days = 9 phases × 10 days.**
- **Cheat-day allowance shrinks each phase:** P1 = 5, P2 = 4, P3 = 3, P4 = 2, P5 = 1, P6 = 0, and stays 0 through P9.
- Exceed your current phase's cheat-day allowance → **eliminated** → restart from **Phase 1, Day 0**.
- The old 14-day freeze/cooldown after elimination is **dropped** (too harsh for a brand play; drives uninstalls).

## 4. Daily mechanic

- **Pure self-honor system.** No verification in v1 (proof-upload is a later-version idea, no point now).
- One daily action: a button (`done` / `off` / `rest`). `off`/`rest` is workout-specific and gets designed at the mechanics stage.
- The exact day-state machine and how each state touches the cheat-day count is **parked for schema-design time** (see Open Questions).

## 5. Competition model

- **Primary = Model A (rolling / always-on):** anyone joins any day and starts their own Day 1.
- **Fairness across join dates** is solved by a **consistency-based, longevity-weighted score** — rank is driven by consistency, not by when you joined, so no one gets an unfair advantage from their start date. Exact formula designed later.
  - *Known trap to handle in the formula:* pure consistency ratio has a small-sample hole (Day-4 player at 100% would outrank a Day-80 player at 97.5%). The formula must let longevity/volume earn weight so the grinder ranks above the newbie.
- **Global leaderboard per track.**
- **Model B (secondary, later):** fixed-roster cohort contests of variable length (e.g. "30-day continuous no_sugar") — short-burst, high-thrill. Premium or free TBD. Not in v1.

## 6. Accounts

- Users **sign up and log in with email + password.** *(Amended 2026-09-13 — original was username + password.)* Email is the sole authentication identity.
- **`username`** is the user's **real / full name** — **optional** and **not unique** (people legitimately share names). Not displayed anywhere in v1; reserved for v2 profile pages (forward-compat storage).
- **`display_name`** is the **leaderboard identity** — required, **unique**, and the only name shown publicly in v1.

## 7. Challenge selection rules

- **One active challenge at a time** per user; must finish or fail before starting another.
- A challenge can be a single track, `ALL`, or (v2) a **pair** of two tracks. Pairs are drawn from `no_sugar` / `no_junk` / `workout` / `deep_work`. `ALL` cannot be paired (already everything). **Pairs are v2** — v1 ships single tracks + `ALL` only, which keeps v1's day-state simple (one task, or `ALL`).

## 8. Monetization

- v1 is **completely free**. Premium features (including Model B contests) come later, once the app grows and demand appears.

## 9. Platform

- Web app in v1, **fully responsive** (laptop / PC / phone / tablet). Mobile app / bigger brand is the ambition.

---

## v1 vs v2 — LOCKED

### v1 (we build now)
- Account signup / login (**email + password**) + real-name (`username`, optional) + display name
- Pick **one** challenge: single track or `ALL`
- Daily self-report check-in button
- Current-status dashboard: current phase, day, cheat days left, streak, rank
- 90/9/10 structure + cheat allowance 5→0
- Elimination → restart Phase 1, Day 0
- Consistency-based, longevity-weighted score
- Global leaderboard per track
- Free
- Responsive web

### v2+ (design-ready, NOT built in v1)
- Pairs (two-track challenges)
- Premium features + Model B fixed-roster contests
- Full history / calendar view of past days
- Other-player profile pages (social)
- **Email verification, password reset, notification delivery** (all need email-sending infrastructure — briefly considered for v1 on 2026-09-13, then deferred to keep v1 core-first)
- Notification delivery (push) — especially with the mobile app
- `communication` track (undecided)

---

## Architectural directive (binding)

Design **every backend layer with v2 in mind**, not just v1. The schema and layers must be forward-compatible so the v1 → v2 transition is smooth and does **not** require redesigning from scratch. v2 should be an extension, never a rewrite.

Practical implications to honor when we design:
- Model a challenge as tied to a **set of tasks**, so single-track / `ALL` / (v2) pairs all fit the same shape.
- Keep a **contest/cohort** concept designable so Model B can slot in.
- Leave schema room for **notifications** and **public profile data** without restructuring.

---

## Open questions (parked, to resolve at the stated phase)

**To resolve first at schema / data-modeling time (the core invariant):**
1. What are the actual possible **states of a day**, and how does each touch the cheat-day count?
2. Is a slip (not-clean day) the same as **consuming one cheat day** — i.e. is the allowance literally "number of slipped days allowed this phase before elimination"?
3. What are `off` vs `rest`, do they cost a cheat day or are they free, and does `rest` even exist for avoidance tracks?

**Must-never-break invariant:** the **cheat-day accounting per phase**. If the app ever miscounts — eliminating someone still within allowance, or letting someone past it — the whole game loses meaning.

**Later:**
- Exact consistency/longevity **score formula**.
- Workout `rest`/`off`-day mechanics.
- Pairing rules (v2).
- `communication` track definition.
