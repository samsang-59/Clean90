// Controller — bridges HTTP req/res to the leaderboard service.
import { getLeaderboard } from '../services/leaderboardService.js';

export function listLeaderboard(req, res, next) {
  try {
    res.json(getLeaderboard(req.validatedQuery));
  } catch (err) {
    next(err);
  }
}
