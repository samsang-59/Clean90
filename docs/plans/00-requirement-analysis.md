# Execution Camp — 00 Requirement Analysis

> **Working name:** Execution Camp (rename anytime).
> This is the first planning doc, written CleanPlates-style: the *what* and the *rules*, in plain language, before any architecture or code. Everything downstream (models, routes, UI) is built from this. Nothing here is code — it's the contract the code must satisfy.
>
> **Status:** DRAFT — a few rules are marked **[CONFIRM]**; we lock those before moving to the architecture doc.

---

## 1. Vision

Execution Camp is a **90-day discipline-transformation platform**. A user picks a **challenge track** (e.g. No Sugar) and works through it in escalating phases over 90 days. Each phase is harder than the last — the room for slipping shrinks as you go. Slip too much and you're **eliminated** and must sit out a cooldown before you can start over. A **global leaderboard** ranks everyone by how disciplined they've been, turning a private grind into public, competitive accountability.

It's the digital version of a real **execution camp** the founder already runs (a private cohort with these phase rules and elimination), now opened up, made self-serve, and made competitive.

**One-line pitch:** "A 90-day discipline gauntlet — escalating challenges, real elimination stakes, and a global leaderboard for who's actually disciplined."

## 2. Who it's for

- **Primary user:** a motivated individual who wants to build a hard habit (cut sugar/junk, get consistent with workouts) and is driven by structure, stakes, and competition.
- **Secondary (future):** the founder as a creator, running public cohorts for their audience.
- **v1 assumption:** users are individuals on a rolling, personal 90-day clock. (Synchronized cohorts/batches = future scope.)

## 3. Core jobs-to-be-done

1. **Enroll** in a challenge track and start my 90-day journey.
2. **Check in daily** — mark whether I held the line today (done / cheat / missed).
3. **See my progress** — which phase/day I'm on, how much "grace" I have left, my streak.
4. **Feel the stakes** — know that crossing my limit eliminates me and costs me a 14-day cooldown.
5. **Compete** — see where I rank on a global leaderboard of the most disciplined.

## 4. Domain glossary (define once, use everywhere)

| Term | Meaning |
|---|---|
| **Track** | A challenge a user can take: No Sugar, No Junk, or Workout. |
| **Phase** | One of 9 stages in a track. Each phase = **10 days**. 9 × 10 = 90 days. |
| **Grace budget** | The number of allowed "off" days **within a phase** before elimination. Shrinks as phases advance. (For food tracks these are *cheat days*; for Workout these are *missed-workout days* — same mechanic, different label.) |
| **Check-in** | A user's daily log for their enrollment. Stored status is `done` or `off` (an `off` day is shown as a "cheat" on food tracks, a "missed" day on Workout). If never logged, it's auto-marked `off` at rollover. |
| **Compliant day** | A day the user held the line (`done`). |
| **Elimination** | Triggered when a user exceeds their phase's grace budget. Ends the current journey. |
| **Cooldown** | A **14-day** lockout after elimination before the user may re-enroll. |
| **Enrollment** | One user's active run of one track: tracks current phase, day, grace used, and status. |
| **Discipline score** | A number computed from a user's check-ins; drives the leaderboard. |
| **Rollover** | The daily system process that advances each active enrollment by a day, finalizes un-logged days, and checks for elimination. |

## 5. The phase model (the heart of the app)

A track runs **9 phases × 10 days = 90 days**. Two things escalate as phases advance:

**(a) The grace budget shrinks.** This is the core difficulty curve and is shared by every track (and by each task in ALL mode):

| Phase | Days | Grace budget (off-days allowed in the phase) |
|---|---|---|
| 1 | 1–10 | 5 |
| 2 | 11–20 | 4 |
| 3 | 21–30 | 3 |
| 4 | 31–40 | 2 |
| 5 | 41–50 | 1 |
| 6 | 51–60 | 0 |
| 7 | 61–70 | 0 |
| 8 | 71–80 | 0 |
| 9 | 81–90 | 0 |

So early on you have slack; from Phase 6 onward, **one slip eliminates you.** The grace budget **resets at the start of each phase** — your Phase 1 cheat days don't carry into Phase 2. **[CONFIRM: per-phase reset, as written — not a single 90-day pool.]**

**(b) The task itself gets harder — Workout only, and only if the user opts into a guided routine.** For No Sugar / No Junk the *task* is constant ("don't eat the thing"); only the grace shrinks. **Workout gives the user a choice at enrollment:**

- **Guided routine** — the app prescribes an escalating per-phase routine (table below); the workout itself intensifies as phases advance.
- **Own routine** — the user already trains their own way, so the app prescribes nothing and simply tracks whether they worked out each day. Here only the *grace budget* escalates, exactly like the food tracks.

Either way the daily question is the same ("Did you complete today's workout?") and the same grace-budget and elimination rules apply. The choice is stored per enrollment as `routine_mode` (`guided` | `own`).

Starting **guided** progression (content we'll refine):

| Phase | Example prescribed routine (guided mode) |
|---|---|
| 1 | 15-min walk + light stretching |
| 2 | 20-min brisk walk + bodyweight basics |
| 3 | Jog/walk intervals + core set |
| … | … (intensity and volume increase) |
| 9 | Full structured workout |

**[CONFIRM: exact Workout *guided* routine per phase — content you (the founder) define; placeholders until you give the real plan. "Own routine" mode needs no content.]**

**(c) Rest days (Workout task only) — ✅ LOCKED (simple version).** Real training includes recovery, so a workout challenge that punished rest days would be bad fitness advice. At enrollment, a **Workout** or **ALL** user picks **up to 2 rest weekdays** (e.g. Sunday, or Sat + Sun), stored as `rest_days`. On a rest weekday the workout task is **not expected**: if the user doesn't log it, rollover marks it `rest` — a neutral **third status** (not `off`), so it **never eats grace, never breaks the streak**, and rest days are excluded from workout accounting. A user may still log a workout on a rest day (counts as `done`, a bonus). Rest days apply **only to the workout task** — No Sugar / No Junk have none. *(A flexible per-week rest **quota** is future scope; v1 uses fixed weekly rest weekdays, max 2.)*

## 6. The tracks (v1)

A user picks **one** of **four** enrollment options (one active enrollment at a time — see §12 #8):

| Track | Type | Daily question | Grace = | Notes |
|---|---|---|---|---|
| **No Sugar** | Abstinence | "Did you avoid sugar today?" | cheat days | Constant task |
| **No Junk** | Abstinence | "Did you avoid junk food today?" | cheat days | Mechanical twin of No Sugar |
| **Workout** | Escalating routine | "Did you complete today's workout?" | missed days | **guided** or **own** routine + **up to 2 weekly rest days** (workout not expected those days) |
| **ALL** (hardcore) | Bundle of all 3 | "Did you do sugar, junk **and** workout today?" | **per-task** budget | Must mark all three daily; slip past the budget in **any one** task → eliminated |

No Sugar and No Junk are the **same engine** with different labels; Workout is the escalating-routine archetype — together they prove the system generalizes. **ALL** reuses the same engine but runs **three tasks in parallel on one shared 90-day clock**: same phases and same shrinking grace, but tracked **per task** (each task has its own 5→0 budget for the phase), and exceeding *any* one eliminates the whole run. A **compliant day in ALL mode = all three tasks done**; missing even one makes that day an `off` day for scoring. **Deep Work and Communication = future scope** (same engine, new content).

**✅ LOCKED: ALL uses per-task grace** — each of the three tasks carries its own 5→0 budget for the phase, and breaching *any one* task's budget ends the whole run.

## 7. Daily lifecycle & the rollover rule

Each day, for each active enrollment:
1. The user submits a **check-in**: `done` or `off` (the workout task on a rest weekday can also be `rest`). Single-track runs submit **one** status per day; **ALL** runs submit **three** (one per task: sugar, junk, workout). *(Proof attachment = future; v1 is self-report.)*
2. At the daily **rollover** (end of the day), any task with **no check-in** is auto-marked `off` (✅ LOCKED — no-check-in counts against the grace budget) — **except** the workout task on the user's rest weekday, which is auto-marked `rest` (neutral: no grace cost, streak unbroken).
3. Rollover recomputes per task: grace used in the current phase, whether the phase boundary is crossed (advance phase, reset grace), whether day 90 is reached (mark **completed**), and whether any grace budget is exceeded (**eliminate**).

**Day boundary (LOCKED):** a "day" is the calendar date in a **single server timezone — Asia/Kolkata — for all users in v1**. Chosen because the launch audience is region-local, so one cron job and one definition of "today" keeps the rollover simple. Per-user timezones are a documented future upgrade (add a `timezone` column, switch the rollover to per-user boundaries; the check-in model doesn't change).

## 8. Elimination & cooldown

- **Elimination trigger:** the moment a user's `off` days **in the current phase** exceed that phase's grace budget. Example: Phase 1 allows 5; logging a 6th cheat day eliminates immediately. In **ALL** mode this is checked **per task** — exceeding the budget in *any one* of the three tasks eliminates the whole run.
- **On elimination:** the enrollment's status becomes `eliminated`; the journey ends. The user's **standing is frozen** at its final value — their row stays visible on the leaderboard but no longer updates, so active users climb past them and they slide down. After cooldown they start a fresh run from Phase 1, Day 1 and climb again (see §9).
- **Cooldown (✅ LOCKED):** the user **cannot re-enroll for 14 days** from the elimination date (`cooldown_until = elimination_date + 14 days`; a Monday elimination → restart the Monday two weeks later). After that, they may start a fresh enrollment from Phase 1, Day 1.

## 9. Leaderboard & discipline score

**There is no contest in v1** (that's future scope, §11). The leaderboard is computed purely from the data the app already collects — each user's **daily check-ins and progression** — so it answers "who has been the most disciplined." It is **derived** from check-in data, never contest-awarded or hand-set.

**Scoring is by "current-run standing," per active run (LOCKED).** The score answers *"how well is your current run going right now?"* — a mix of quality, progress, and momentum — measured only on your current 90-day run, so it does **not** depend on when you started. This is what makes the board a fair, live competition across users with different start dates (a cumulative all-time total would let early joiners hold an uncatchable lead — rejected for that reason).

**The three terms** (all from the current run):

| Term | Definition | Why it's there |
|---|---|---|
| **Compliance rate** | `compliant days ÷ days elapsed`, as a % (e.g. 27/30 = 90%) | The *equalizer* — a ratio, so a day-5 user at 100% ties a day-50 user at 100%. Biggest lever. |
| **Current phase** | which phase you're in now, 1–9 | Earned *progress/survival* (grace shrinks to 0 by Phase 6). Everyone advances at the same rate, so it's start-date-independent and catchable. |
| **Current streak** | consecutive compliant days ending today; **resets to 0 on an off day** | *Live momentum* — makes the board volatile: a leader who slips loses their streak and can be overtaken. |

Supporting definitions: a **compliant day** = logged `done`; an **off day** = logged `off` or auto-marked off; **days elapsed** = current day number of the run.

**Proposed formula (weights tunable):**

```
standing = compliance_rate%      × 1.0     // up to 100 pts — quality core
         + current_phase (1–9)   × 8       // up to  72 pts — how far you've survived
         + current_streak (days) × 1.5     // grows with momentum, resets on a slip
```

*Worked example:* Veteran (day 50, Phase 5, 100%, 50-streak) = 100+40+75 = **215**. Newcomer (day 5, Phase 1, 100%, 5-streak) = 100+8+7.5 = **115.5**. If the veteran then takes one cheat day (→98%, streak 0) they fall to **138**, and a clean newcomer keeps climbing — the lead is catchable and slips are punished live.

**Eliminated runs** freeze at their final standing and slide down as active users climb, until the user restarts after cooldown (§8). **No seasonal reset in v1** — a live standings board doesn't need one (a slipping leader is already catchable). Rolling enrollment stays; true synchronized cohorts are future scope (§11).

**Separate board per track (LOCKED).** There are **four leaderboards** — No Sugar, No Junk, Workout, and ALL — each ranking only the runs on that track. A 1-task grind isn't compared against the 3-task ALL grind. (In ALL mode, "compliant day" = all three tasks done, so its compliance %, streak, and standing use the all-three definition.)

**Implementation (v1):** on a board load, the server computes each run's standing for that track from its check-ins (compliance %, phase, streak), sorts, and returns (cache later if needed). Because v1 is self-report, boards reflect *self-reported* discipline.

## 10. Verification approach

- **v1: self-report (honor system).** Users tap their daily status. Simple, fast, enough to demonstrate every piece of engine logic.
- **Design for the future:** each check-in record is modeled so an **optional proof artifact** (photo/note) can attach later — because once a leaderboard carries real stakes, verification becomes the central trust problem. (Strong interview talking point.)

## 11. Out of scope for v1 (deliberate, not forgotten)

These are **future scope** — naming them shows product thinking:
- The **weekend contest engine** (LeetCode-style scored events). v1 ships the leaderboard only.
- **Proof upload / review** of task completion.
- **Synchronized cohorts / batches** (v1 is rolling enrollment).
- **Deep Work** and **Communication** tracks.
- **Multiple plan durations** (30 / 60 / 90 / 180 days). v1 is a single **90-day** plan; variable lengths re-open the grace curve and fragment the leaderboard, so they wait for a normalized standing.
- **Custom track combinations** (any 2 of the 3 tasks, without full ALL). Engine supports it; deferred to avoid leaderboard fragmentation.
- **Seasonal leaderboard resets** (optional — for newcomer motivation at large scale; v1 keeps one permanent all-time board).
- A **new feature** the founder will specify later (placeholder — TBD).
- Notifications/reminders, social/follow features, payments.

## 12. Decisions (all locked)

1. **Grace reset:** ✅ **LOCKED** — grace budget resets at the start of each phase (not a single 90-day pool).
2. **No-check-in default:** ✅ **LOCKED** — a day (per task) with no check-in is auto-marked `off` and counts against the budget.
3. **Day boundary / timezone:** ✅ **LOCKED** — single server timezone (Asia/Kolkata) for v1.
4. **Cooldown:** ✅ **LOCKED** — flat +14 days from elimination, then restart from Phase 1 Day 1.
5. **Leaderboard (see §9):** ✅ **LOCKED** — current-run standing (compliance % ×1.0 + phase ×8 + streak ×1.5), eliminated runs **freeze** and slide, no seasonal reset, separate board per track. *(Weights tunable.)*
6. **Workout routine content:** ✅ noted — founder supplies the real per-phase **guided** plan later (placeholders for now).
7. **Workout routine mode:** ✅ **LOCKED** — Workout offers **guided vs own** routine at enrollment (`routine_mode`; own-mode escalates grace only).
8. **Enrollment shape:** ✅ **LOCKED** — **one active enrollment at a time**; the chosen track is one of **four** — No Sugar, No Junk, Workout, or **ALL** (hardcore: three parallel tasks on one clock, per-task grace, any breach eliminates). Separate leaderboard per track. *(Custom 2-track combinations like No Sugar + No Junk = future scope — the engine supports them, but they'd fragment the leaderboard.)*

✅ **Doc 00 fully locked.** ALL-mode grace is **per task** (confirmed): each task its own 5→0 budget; breaching any one ends the run. Four separate leaderboards (No Sugar / No Junk / Workout / ALL) confirmed.

---

*Next doc (after we lock the above): `01-architecture-decisions.md` + `02-models.md`. We do not touch architecture until this requirement doc is agreed — same discipline CleanPlates used.*
