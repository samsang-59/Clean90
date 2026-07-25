# Execution Camp — 07 Project Structure

> The complete file tree (this matches the scaffold already in `execution-camp/`). Each file maps to a plan doc and a build phase, so "where does this go / when do I build it" is never a guess. `[P#]` = the phase from `06-phase-wise-plan.md`.

```
execution-camp/
├── package.json                  # root: dev (concurrently), build, install:all
├── .env.example                  # JWT_SECRET/EXPIRES, API_PORT, ROLLOVER_TZ/CRON, APP_URL
├── .gitignore
├── README.md
├── STRUCTURE.md                  # short tree (this doc is the detailed one)
│
├── server/                       # Node + Express + SQLite backend
│   ├── package.json              # express, cors, dotenv, zod, jsonwebtoken, bcryptjs, node-cron
│   ├── index.js                  # [P1] bootstrap: middleware, routers, scheduler, error handler
│   ├── db.js                     # [P1/2] open SQLite, schema (users/enrollments/checkins)+indexes
│   ├── core/
│   │   ├── config.js             # [P1] typed env config
│   │   ├── auth.js               # [P1] hash/verify password, sign/verify JWT
│   │   └── time.js               # [P1/3] server-TZ dates: todayTZ, addDays, dayNumber,
│   │   │                         #        isRestDay, dayIsCompliant
│   ├── middleware/
│   │   ├── auth.js               # [P1] requireAuth
│   │   └── error.js              # [P1] central error handler (.status/.code -> JSON)
│   ├── engine/
│   │   └── phases.js             # [P2] phaseForDay, graceFor, phaseDayRange, tasksForTrack
│   ├── routes/
│   │   ├── auth.js               # [P1] register / login / me
│   │   ├── tracks.js             # [P2] list tracks + phase/grace config
│   │   ├── enrollments.js        # [P2] enroll / getMyEnrollment
│   │   ├── checkins.js           # [P3] submitCheckin / getCheckins
│   │   └── leaderboard.js        # [P4] per-track ranking
│   ├── services/
│   │   ├── rollover.js           # [P3] daily engine: auto-off, rest, eliminate, advance
│   │   └── scoring.js            # [P4] standingForRun, complianceRate, compliantDays
│   ├── workers/
│   │   └── scheduler.js          # [P3] node-cron -> runRollover
│   └── data/                     # SQLite file lives here (gitignored)
│
└── web/                          # React + Vite + Tailwind frontend  [P5]
    ├── package.json              # react, react-dom, react-router-dom, tailwind, sonner, lucide
    ├── vite.config.js            # /api proxy -> :5174
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── index.html
    └── src/
        ├── main.jsx              # mount + router + toaster
        ├── App.jsx               # routes + protected-route guard
        ├── index.css             # tailwind + theme
        ├── lib/
        │   ├── api.js            # backend client (configurable base URL)
        │   ├── constants.js      # TRACKS, WEEKDAYS, MAX_REST_DAYS
        │   └── utils.js          # cn() helper
        ├── context/
        │   └── AuthContext.jsx   # JWT + current user, login/register/logout
        ├── pages/
        │   ├── Login.jsx, Register.jsx
        │   ├── Enroll.jsx        # track + routineMode + rest-day picker
        │   ├── Dashboard.jsx     # PhaseProgress + CheckInWidget
        │   └── Leaderboard.jsx
        └── components/
            ├── Nav.jsx, PhaseProgress.jsx, CheckInWidget.jsx, LeaderboardTable.jsx
            └── ui/
                ├── Button.jsx, Field.jsx, Card.jsx
```

## Where the plan lives
The planning pack (`00`–`07`, `SCOPE`, `FUNCTION-WALKTHROUGHS`, testing plan) currently sits in `ExecutionCamp-Plan/`. Best practice is to copy it into the repo at `execution-camp/docs/plans/` so it travels with the code and any coding agent reading the project sees it. (Optional — do it whenever you like.)

---

*Next: per-page design docs (frontend components/state per screen) + the round-based API testing plan.*
