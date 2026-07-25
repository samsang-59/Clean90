# Execution Camp — Project Structure

Skeleton generated from the planning pack. Every source file is a stub with a
header comment (purpose + which phase implements it). Fill in phase by phase.

```
execution-camp/
├── package.json              # root scripts: dev (concurrently), install:all, build
├── .env.example              # JWT, API_PORT, ROLLOVER_TZ/CRON  → copy to .env
├── .gitignore
├── README.md
├── STRUCTURE.md              # this file
│
├── server/                   # Node + Express + SQLite backend
│   ├── package.json          # express, zod, jsonwebtoken, bcryptjs, node-cron
│   ├── index.js              # [P1] app bootstrap: middleware, routers, scheduler
│   ├── db.js                 # [P1/2] sqlite open + schema + exports `db`
│   ├── core/
│   │   ├── config.js         # [P1] typed env config
│   │   └── auth.js           # [P1] hash/verify pw, sign/verify JWT
│   ├── middleware/
│   │   ├── auth.js           # [P1] requireAuth
│   │   └── error.js          # [P1] central error handler
│   ├── engine/
│   │   └── phases.js         # [P2/3] 9-phase model + grace-budget table (REAL)
│   ├── services/
│   │   ├── rollover.js       # [P3] daily state machine (advance/eliminate)
│   │   └── scoring.js        # [P4] discipline score formula
│   ├── workers/
│   │   └── scheduler.js      # [P3] node-cron wrapper around rollover
│   ├── routes/
│   │   ├── auth.js           # [P1] register / login / me
│   │   ├── tracks.js         # [P2] list tracks + phase/grace config
│   │   ├── enrollments.js    # [P2] enroll (also handles restart) / my-enrollment
│   │   ├── checkins.js       # [P3] submit check-in / history
│   │   └── leaderboard.js    # [P4] global ranking
│   └── data/                 # sqlite file lives here (gitignored)
│
└── web/                      # React + Vite + Tailwind frontend  [Phase 5]
    ├── package.json          # react, react-router-dom, tailwind
    ├── vite.config.js        # /api proxy → :5174
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── index.html
    └── src/
        ├── main.jsx          # mount + router + toaster
        ├── App.jsx           # routes + protected-route guard
        ├── index.css         # tailwind + theme
        ├── lib/{api,constants,utils}.js
        ├── context/AuthContext.jsx    # JWT + current user
        ├── pages/{Login,Register,Enroll,Dashboard,Leaderboard}.jsx
        └── components/
            ├── Nav.jsx, PhaseProgress.jsx, CheckInWidget.jsx, LeaderboardTable.jsx
            └── ui/{Button,Field,Card}.jsx
```

## Build order (see ../ExecutionCamp-Plan/06-phase-wise-plan.md)
- **P1** Scaffold + auth (users, register/login/me, error handler)
- **P2** Tracks config + enrollment (enroll, my-enrollment) + phase engine
- **P3** Check-ins + rollover state machine + scheduler  → API test Round 1–2
- **P4** Discipline score + leaderboard                  → API test Round 3
- **P5** Frontend, page by page, wired to the tested API
