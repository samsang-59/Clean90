// Leaderboard route — Phase 4.  GET /?track=no_sugar|no_junk|workout|all&page=&size=
// One board PER TRACK (00-req §9): ranks that track's runs by current-run standing
// (services/scoring.js standingForRun); eliminated runs appear frozen. Never hand-set.
// Compute-on-read (02-models §9): each run's standing is derived from its check-ins on
// every load — honest and un-fakeable; a denormalized column is the documented growth path.
import { Router } from 'express';
import { z } from 'zod';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { phaseForDay } from '../engine/phases.js';
import { standingForRun } from '../services/scoring.js';

const router = Router();

// ── schema (05-schemas.md — leaderboardQuery) ────────────────────────────────
// z.coerce because query params arrive as strings.
const TRACK = z.enum(['no_sugar', 'no_junk', 'workout', 'all']);
const leaderboardQuery = z.object({
  track: TRACK,
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(50),
});

// Every run on this track (active + eliminated + completed), with its owner's name.
// INDEX(track, status) from 02-models covers this filter.
const runsForTrack = db.prepare(`
  SELECT e.*, u.display_name FROM enrollments e
  JOIN users u ON u.id = e.user_id
  WHERE e.track = ?
`);
const checkinsFor = db.prepare(`SELECT * FROM checkins WHERE enrollment_id = ?`);

// GET /api/v1/leaderboard?track=...  -> LeaderboardRow[]
router.get('/', requireAuth, (req, res, next) => {
  const parsed = leaderboardQuery.safeParse(req.query);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: 'Invalid input', details: parsed.error.flatten().fieldErrors });
  }
  try {
    const { track, page, size } = parsed.data;

    // score every run for this track from its own check-ins
    const rows = runsForTrack.all(track).map((e) => ({
      displayName: e.display_name,
      standing: standingForRun(e, checkinsFor.all(e.id)),
      currentPhase: phaseForDay(e.current_day),
      currentDay: e.current_day,
      status: e.status,
      frozen: e.status === 'eliminated', // frozen runs are shown but no longer move
    }));

    // rank: standing desc, tie-break on further progress for stable ordering
    rows.sort((a, b) => b.standing - a.standing || b.currentDay - a.currentDay);

    // paginate + attach absolute rank
    const start = (page - 1) * size;
    const paged = rows
      .slice(start, start + size)
      .map((r, i) => ({ rank: start + i + 1, ...r }));

    res.json(paged);
  } catch (err) {
    next(err);
  }
});

export default router;
