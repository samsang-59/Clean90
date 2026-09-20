// LeaderboardTable — Phase 5. Desktop = grid table; mobile = stacked cards
// (docs/design — Leaderboard / M4). Rows: rank, athlete (+ FROZEN), phase, day,
// compliance, standing. The current user's row is highlighted (matched by name).
import { avatarColor, MEDALS } from '../lib/constants.js';
import { cn } from '../lib/utils.js';

function rankMark(rank) {
  return rank <= 3 ? MEDALS[rank - 1] : String(rank);
}

export function LeaderboardTable({ rows, youName }) {
  if (!rows?.length) {
    return (
      <div className="ec-card rounded-[18px] p-10 text-center text-[14px] text-ink/50">
        No runs on this board yet — be the first.
      </div>
    );
  }

  return (
    <div className="rounded-[18px] border border-white/[.08] bg-white/[.04] md:overflow-hidden">
      {/* Desktop header */}
      <div className="hidden grid-cols-[70px_1.6fr_1fr_1fr_1fr_110px] gap-3 border-b border-white/[.07] px-6 py-3.5 text-[10.5px] font-semibold uppercase tracking-[1px] text-ink/45 md:grid">
        <span>Rank</span>
        <span>Athlete</span>
        <span>Phase</span>
        <span>Day</span>
        <span>Compliance</span>
        <span className="text-right">Standing</span>
      </div>

      {/* Rows */}
      <div className="flex flex-col gap-2.5 p-3 md:gap-0 md:p-0">
        {rows.map((r) => {
          const you = r.displayName === youName;
          const frozen = r.frozen || r.status === 'eliminated';
          return (
            <div
              key={`${r.rank}-${r.displayName}`}
              className={cn(
                // mobile card / desktop grid row
                'items-center rounded-[13px] border p-3 md:grid md:grid-cols-[70px_1.6fr_1fr_1fr_1fr_110px] md:gap-3 md:rounded-none md:border-x-0 md:border-t-0 md:border-b md:border-b-white/[.05] md:px-6 md:py-3.5',
                you
                  ? 'animate-climb border-lime/35 bg-[linear-gradient(90deg,rgba(198,255,61,.14),rgba(198,255,61,.02))]'
                  : cn('border-white/[.07] bg-white/[.03] md:bg-transparent', frozen && 'opacity-60'),
                'flex justify-between md:justify-normal'
              )}
            >
              {/* Rank */}
              <span
                className={cn(
                  'order-1 font-bold',
                  r.rank <= 3 ? 'text-[18px] text-ink' : 'text-[15px] text-ink/50'
                )}
              >
                {rankMark(r.rank)}
              </span>

              {/* Athlete */}
              <div className="order-2 flex min-w-0 flex-1 items-center gap-3 px-3 md:px-0">
                <div
                  className="h-8 w-8 flex-none rounded-[10px]"
                  style={{ background: avatarColor(r.rank) }}
                />
                <span
                  className={cn(
                    'truncate text-[14px] font-bold',
                    you ? 'text-lime' : frozen ? 'text-ink/55' : 'text-ink'
                  )}
                >
                  {r.displayName}
                </span>
                {frozen && (
                  <span className="rounded-[5px] bg-danger/15 px-1.5 py-[3px] text-[8.5px] font-bold uppercase tracking-[1px] text-danger">
                    Frozen
                  </span>
                )}
                {/* mobile subline */}
                <span className="ml-1 truncate text-[10.5px] font-medium text-ink/45 md:hidden">
                  P{r.currentPhase} · D{r.currentDay} ·{' '}
                  {r.compliance != null ? Math.round(r.compliance) : '—'}%
                </span>
              </div>

              {/* Desktop-only columns */}
              <span className="order-3 hidden text-[13.5px] font-semibold text-ink/75 md:block">
                {r.currentPhase}
              </span>
              <span className="hidden text-[13.5px] font-semibold text-ink/75 md:block">
                {r.currentDay}
              </span>
              <span className="hidden text-[13.5px] font-semibold text-ink/75 md:block">
                {r.compliance != null ? Math.round(r.compliance) : '—'}%
              </span>

              {/* Standing */}
              <span
                className={cn(
                  'order-4 text-[16px] font-bold md:text-right',
                  you ? 'text-lime' : 'text-ink/85'
                )}
              >
                {Math.round(r.standing)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default LeaderboardTable;
