// Leaderboard ("Ranks") — Phase 5. Per-track board with tabs + pager
// (docs/design — Leaderboard / M4). Defaults to the user's current run track,
// read from the shared layout context (no extra enrollment fetch).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { toast } from 'sonner';
import { LeaderboardTable } from '../components/LeaderboardTable.jsx';
import { Button } from '../components/ui/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';
import { BOARD_TABS } from '../lib/constants.js';
import { cn, errorMessage } from '../lib/utils.js';

const PAGE_SIZE = 50;

export default function Leaderboard() {
  const { user } = useAuth();
  const { enrollment } = useOutletContext();
  const [track, setTrack] = useState('no_sugar');
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const userPicked = useRef(false);

  // Default the board to the user's active run track — unless they've switched tabs.
  useEffect(() => {
    if (!userPicked.current && enrollment?.status === 'active' && enrollment.track) {
      setTrack(enrollment.track);
    }
  }, [enrollment]);

  const load = useCallback(async (t, p) => {
    setLoading(true);
    try {
      setRows(await api.leaderboard({ track: t, page: p, size: PAGE_SIZE }));
    } catch (err) {
      toast.error(errorMessage(err));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(track, page);
  }, [track, page, load]);

  function switchTrack(t) {
    if (t === track) return;
    userPicked.current = true;
    setPage(1);
    setTrack(t);
  }

  return (
    <>
      <div className="mb-5 flex items-end justify-between gap-6">
        <div>
          <div className="text-[12px] font-medium uppercase tracking-[1.5px] text-ink/50">
            🏆 Global ranks
          </div>
          <h1 className="mt-1 text-[23px] font-bold tracking-[-.5px] md:text-[28px]">
            Most disciplined
          </h1>
        </div>
        <p className="hidden max-w-[280px] text-right text-[12.5px] leading-[1.5] text-ink/50 md:block">
          Live standing = compliance% + phase×8 + streak×1.5. Eliminated runs freeze and slide.
        </p>
      </div>

      {/* Track tabs */}
      <div className="mb-[18px] flex max-w-[520px] gap-2">
        {BOARD_TABS.map((t) => {
          const active = track === t.id;
          return (
            <button
              key={t.id}
              onClick={() => switchTrack(t.id)}
              className={cn(
                'flex-1 rounded-[22px] py-2.5 text-[12.5px] font-semibold transition-colors',
                active ? 'bg-lime text-[#101010]' : 'bg-white/[.06] text-ink/55 hover:text-ink/80'
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="ec-card h-72 animate-pulse rounded-[18px]" />
      ) : (
        <LeaderboardTable rows={rows} youName={user?.displayName} />
      )}

      {/* Pager */}
      <div className="mt-5 flex items-center justify-center gap-4">
        <Button
          variant="ghost"
          size="md"
          disabled={page === 1 || loading}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          ← Prev
        </Button>
        <span className="text-[13px] font-semibold text-ink/50">Page {page}</span>
        <Button
          variant="ghost"
          size="md"
          disabled={loading || rows.length < PAGE_SIZE}
          onClick={() => setPage((p) => p + 1)}
        >
          Next →
        </Button>
      </div>
    </>
  );
}
