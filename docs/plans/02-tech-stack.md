# Execution Camp — Doc 02: Tech Stack

*Status: LOCKED (2026-09-08). Decided in the tech-stack phase. DB engine is intentionally deferred to the schema phase.*

---

## Guiding principle

Reuse the stack Sangram already knows (Node/Express + SQL-family), so all the effort goes into **architecture** — owning and reasoning about every layer — rather than fighting new tooling. This is an architecture rebuild, not a tooling experiment.

## Locked choices

| Concern | Choice | Why |
|---|---|---|
| Runtime | **Node.js** | Known, fits backend focus |
| Framework | **Express** | Known, minimal, layer-friendly |
| Language | **JavaScript** | No TypeScript (not yet learnt); avoid diluting the architecture goal |
| Module system | **ESM** (`import`/`export`) | Modern default; syntax-only change from CommonJS |
| Validation | **Zod** | Strict validation at the boundary |
| Auth | **JWT + bcrypt** | Stateless tokens + password hashing |
| Testing | **Jest + Supertest** | Unit tests + HTTP-level route tests |

## Deferred (decided later, on purpose)

- **Database engine + SQL vs NoSQL** → decided in the **schema / data-modeling** phase, because the data shape should drive that choice.
- **Scheduler / background job dependency** → decided in the **service-layer** phase. Execution Camp is time-driven (days roll over, phases advance, "did they check in today"). Whether that needs a scheduled background job or can be computed on-read is a service-layer decision; a scheduler library only enters the stack if we choose the job route.

## Discipline note (because we're on JS, not TS)

TypeScript would have forced clarity on the data shape each layer hands the next. Since we're on plain JS, we enforce that same discipline two other ways, and will hold to it every layer:
1. **Strict boundary validators** (Zod) — nothing malformed gets past the edge.
2. **Documented per-function contracts** — every function states what it takes and returns.

## Known setup gotcha (flagged, not a blocker)

**Jest + ESM** needs a little extra config (Jest grew up around CommonJS). Solved with a few config lines at the setup phase — noted here so it doesn't surprise us later.
