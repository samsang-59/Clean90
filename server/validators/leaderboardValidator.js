// Validators — leaderboard query shape (05-schemas.md). [P4]
import { z } from 'zod';
import { TRACKS } from '../engine/phases.js';

const TRACK = z.enum(TRACKS);

// z.coerce because query params arrive as strings.
export const leaderboardQuery = z.object({
  track: TRACK,
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(50),
});
