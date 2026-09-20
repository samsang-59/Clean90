// Service — leaderboard ranking logic. [P4]
// Compute-on-read (02-models §9): each run's standing is derived from its
// check-ins on every load — honest and un-fakeable; a denormalized column is
// the documented growth path (see docs/plans/10-database-review-findings.md,
// "Scale" section, for the cost of that choice at large data volumes).
import { phaseForDay } from '../engine/phases.js';
import { standingForRun, complianceRate } from './scoring.js';
import * as enrollmentRepository from '../repositories/enrollmentRepository.js';
import * as checkinRepository from '../repositories/checkinRepository.js';

// getLeaderboard({track, page, size}) -> ranked, paginated LeaderboardRow[]
export function getLeaderboard({ track, page, size }) {
  const runs = enrollmentRepository.findAllByTrackWithOwnerName(track);

  // ONE batched query for every run's check-ins, instead of one query per run
  // (scale findings §3). Standing is computed in JS, so the sort/slice below
  // still can't move into SQL — that needs a denormalized standing column, the
  // documented growth path — but the query count is now 2, not 1 + N.
  const checkinsByRun = checkinRepository.findAllByEnrollmentIds(runs.map((e) => e.id));

  // score every run for this track from its own check-ins
  const rows = runs.map((e) => {
    const checks = checkinsByRun.get(e.id) ?? [];
    return {
      displayName: e.display_name,
      standing: standingForRun(e, checks),
      compliance: complianceRate(e, checks), // 0..100, for the board's Compliance column
      currentPhase: phaseForDay(e.current_day),
      currentDay: e.current_day,
      status: e.status,
      frozen: e.status === 'eliminated', // frozen runs are shown but no longer move
    };
  });

  // rank: standing desc, tie-break on further progress for stable ordering
  rows.sort((a, b) => b.standing - a.standing || b.currentDay - a.currentDay);

  // paginate + attach absolute rank
  const start = (page - 1) * size;
  return rows.slice(start, start + size).map((r, i) => ({ rank: start + i + 1, ...r }));
}
