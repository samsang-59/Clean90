// App bootstrap — Phase 1 (auth) + Phase 2 (tracks, enrollments) + Phase 3 (check-ins,
// rollover scheduler) + Phase 4 (leaderboard). Express app, CORS, JSON, health, routers,
// error handler. All routes are versioned under /api/v1.
import express from 'express';
import cors from 'cors';
import { config } from './core/config.js';
import './db.js'; // side effect: open DB + create tables
import authRouter from './routes/auth.js';
import tracksRouter from './routes/tracks.js';
import enrollmentsRouter from './routes/enrollments.js';
import checkinsRouter from './routes/checkins.js';
import leaderboardRouter from './routes/leaderboard.js';
import { errorHandler } from './middleware/error.js';
import { startScheduler } from './workers/scheduler.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/v1/health', (req, res) => res.json({ ok: true }));
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/tracks', tracksRouter);
app.use('/api/v1/enrollments', enrollmentsRouter);
app.use('/api/v1/checkins', checkinsRouter);
app.use('/api/v1/leaderboard', leaderboardRouter);

app.use(errorHandler);

app.listen(config.apiPort, () => {
  console.log(`Execution Camp server on http://localhost:${config.apiPort} (Phase 4)`);
  startScheduler(); // nightly rollover cron
});
