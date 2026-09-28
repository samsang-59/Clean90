// App bootstrap. Mount order matters: body parsing, then routers, then the
// 404, then the error handler LAST (Express only routes errors to a handler
// mounted after the thing that threw).
import express from 'express';
import cors from 'cors';
import { config } from './core/config.js';
import { verifyConnection } from './db.js';
import { notFound, errorHandler } from './middleware/error.js';
import { register } from './services/authService.js';

// --- Routers are mounted here as each phase lands ---
import authRouter from './routes/auth.js';                    // P1
// import tracksRouter from './routes/tracks.js';             // P2
// import enrollmentsRouter from './routes/enrollments.js';   // P2
// import checkinsRouter from './routes/checkins.js';         // P3
// import dashboardRouter from './routes/dashboard.js';       // P4
// import leaderboardRouter from './routes/leaderboard.js';   // P4

export const app = express();

app.use(cors({ origin: config.appUrl }));
app.use(express.json());

// Doc 04: every route lives under /api/v1 so a v2 surface can be added later
// without breaking v1 clients.
const API = '/api/v1';


app.get(`${API}/health`, (req, res) => {
  res.status(200).json({ status: 'ok', env: config.env });
});

app.use(`${API}/auth`, authRouter);                  // P1
// app.use(`${API}/tracks`, tracksRouter);           // P2
// app.use(`${API}/enrollments`, enrollmentsRouter); // P2
// app.use(`${API}/checkins`, checkinsRouter);       // P3
// app.use(`${API}/dashboard`, dashboardRouter);     // P4
// app.use(`${API}/leaderboard`, leaderboardRouter); // P4

app.use(notFound);
app.use(errorHandler);

// Exported without listening so Supertest can drive `app` directly, with no
// port bound and no scheduler running.
export async function start() {
  const info = await verifyConnection();
  console.log(`[db] connected to "${info.db}"`);

  // startScheduler();  // P5 — the nightly no-show sweep

  app.listen(config.port, () => {
    console.log(`[api] listening on http://localhost:${config.port}${API}`);
  });
}

// Only boot when run directly (node index.js), never when imported by a test.
if (process.argv[1] && process.argv[1].endsWith('index.js')) {
  start().catch((err) => {
    console.error('[boot] failed to start:', err.message);
    process.exit(1);
  });
}
