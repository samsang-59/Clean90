// Dashboard ("Camp") — Phase 5. The daily home: rank hero, stat chips, shields/grace,
// check-in, and phase history. Falls back to Enroll (no run) or an Eliminated/cooldown
// screen. Reads GET /enrollments/me, /checkins/me, and /leaderboard (for rank + neighbors).
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { PhaseProgress } from '../components/PhaseProgress.jsx';
import { CheckInWidget } from '../components/CheckInWidget.jsx';
import { Button } from '../components/ui/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';
import { TRACK_BY_ID, TASK_META, avatarColor } from '../lib/constants.js';
import { cn, daysUntil, formatShortDate } from '../lib/utils.js';

const PHASE_DAYS = 10;
const COOLDOWN_DAYS = 14;

// ── Rank hero: standing, live rank, and "pts to overtake #N" (all derived from the board) ──
function RankHero({ enrollment, rankInfo }) {
  const trackLabel = TRACK_BY_ID[enrollment.track]?.label ?? enrollment.track;
  const standing = Math.round(enrollment.standing);
  const rank = rankInfo?.rank;
  const above = rankInfo?.above; // { name, standing } or null
  const gap = above ? Math.max(0, Math.round(above.standing - enrollment.standing)) : 0;
  const pct = above && above.standing > 0 ? Math.min(100, (enrollment.standing / above.standing) * 100) : 100;

  return (
    <div className="rounded-[20px] border border-lime/[.28] bg-[linear-gradient(135deg,rgba(198,255,61,.13),rgba(198,255,61,.02))] p-6">
      <div className="flex items-center gap-5">
        <div className="grid h-[88px] w-[88px] flex-none place-items-center rounded-badge bg-accent-gradient shadow-lime-lg">
          <span className="text-[10px] font-bold uppercase tracking-[1px] text-black/55">Rank</span>
          <span className="text-[38px] font-bold leading-[.85] text-[#101010]">
            {rank ? `#${rank}` : '—'}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-medium uppercase tracking-[1px] text-ink/55">
            {trackLabel} · Global standing
          </div>
          <div className="my-1 flex items-baseline gap-2.5">
            <span className="text-[44px] font-bold leading-none text-lime">{standing}</span>
          </div>
          {above ? (
            <>
              <div className="mb-1.5 text-[11.5px] font-medium text-ink/55">
                {gap} pts to overtake <b className="text-ink">#{rank - 1} {above.name}</b>
              </div>
              <div className="h-[9px] overflow-hidden rounded-[5px] bg-white/10">
                <div
                  className="h-full rounded-[5px] bg-[linear-gradient(90deg,#7ce000,#c6ff3d)]"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </>
          ) : (
            <div className="text-[11.5px] font-medium text-lime">
              {rank === 1 ? "You're #1 — hold the line." : 'Climbing the board.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Shields / grace: per-phase off-day budget remaining ──
function ShieldsCard({ enrollment }) {
  const grace = enrollment.grace ?? {};
  const tasks = Object.keys(grace);
  const totalLeft = tasks.reduce((n, t) => n + grace[t].left, 0);
  const budget = tasks.length ? grace[tasks[0]].budget : 0;
  const danger = totalLeft === 0;
  const multi = tasks.length > 1;

  return (
    <div
      className={cn(
        'rounded-[20px] p-[22px]',
        danger
          ? 'border border-danger/30 bg-[linear-gradient(145deg,rgba(255,90,110,.12),rgba(255,90,110,.02))]'
          : 'ec-card'
      )}
    >
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[1px] text-ink/65">
          Shields · Phase {enrollment.currentPhase}
        </span>
        <span
          className={cn(
            'rounded-[6px] px-2 py-[3px] text-[10px] font-bold uppercase tracking-[1px]',
            danger ? 'bg-danger/15 text-danger' : 'bg-lime/15 text-lime'
          )}
        >
          {danger ? 'Danger' : 'Holding'}
        </span>
      </div>

      {multi ? (
        <div className="flex flex-col gap-2">
          {tasks.map((t) => (
            <div key={t} className="flex items-center justify-between text-[12.5px]">
              <span className="text-ink/70">{TASK_META[t].label}</span>
              <span className={cn('font-semibold', grace[t].left === 0 ? 'text-danger' : 'text-ink/85')}>
                {grace[t].left} / {grace[t].budget} left
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-3.5">
          <div className="grid h-[52px] w-[52px] flex-none place-items-center rounded-[15px] border-[1.5px] border-dashed border-danger/60 text-[24px] opacity-50">
            🛡
          </div>
          <div className="text-[13px] leading-[1.4] text-ink/70">
            {budget === 0 ? (
              <>
                Grace budget is <b className="text-danger">zero</b> this phase — one slip ends the run.
              </>
            ) : (
              <>
                {totalLeft} of {budget} shields left. From <b className="text-lime">Phase 6</b> the
                budget is zero — one slip ends the run.
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── History strip for the current phase (10 cells) ──
function HistoryStrip({ enrollment, checkins }) {
  const phase = enrollment.currentPhase;
  const first = (phase - 1) * PHASE_DAYS + 1;
  const last = phase * PHASE_DAYS;

  const stateFor = (d) => {
    if (d > enrollment.currentDay) return d === enrollment.currentDay ? 'today' : 'future';
    const dayChecks = checkins.filter((c) => c.dayNumber === d);
    if (d === enrollment.currentDay) return 'today';
    if (dayChecks.length === 0) return 'future';
    if (dayChecks.some((c) => c.status === 'off')) return 'off';
    if (dayChecks.length && dayChecks.every((c) => c.status === 'rest')) return 'rest';
    return 'done';
  };

  const cells = [];
  let clean = 0;
  let slips = 0;
  for (let d = first; d <= last; d++) {
    const st = stateFor(d);
    if (st === 'done') clean++;
    if (st === 'off') slips++;
    cells.push({ d, st });
  }

  const color = {
    done: 'bg-history-done',
    off: 'bg-history-off',
    today: 'bg-history-today',
    future: 'bg-history-future',
    rest: 'bg-white/[.15]',
  };

  return (
    <div className="ec-card rounded-[20px] px-6 py-[22px]">
      <div className="mb-3.5 flex items-baseline justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[1.5px] text-ink/55">
          Phase {phase} · Days {first}–{last}
        </span>
        <span className="text-[11px] font-medium text-ink/40">
          {slips} slip{slips === 1 ? '' : 's'} · {clean} clean
        </span>
      </div>
      <div className="flex gap-2">
        {cells.map(({ d, st }) => (
          <div
            key={d}
            className={cn('aspect-square flex-1 rounded-[6px]', color[st])}
            style={st === 'today' ? { boxShadow: '0 0 0 2px rgba(198,255,61,.4)' } : undefined}
            title={`Day ${d}`}
          />
        ))}
      </div>
    </div>
  );
}

// ── Mini leaderboard: the user's neighborhood on the board ──
function MiniLeaderboard({ rows, rank, onOpen }) {
  if (!rows?.length) return null;
  const idx = rank ? rows.findIndex((r) => r.rank === rank) : -1;
  const start = idx >= 0 ? Math.max(0, Math.min(idx - 1, rows.length - 3)) : 0;
  const slice = rows.slice(start, start + 3);

  return (
    <div className="ec-card flex-1 rounded-[20px] px-5 pb-3.5 pt-5">
      <div className="mb-3.5 flex items-baseline justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[1.5px] text-ink/55">
          You're climbing
        </span>
        <button onClick={onOpen} className="text-[11.5px] font-semibold text-lime hover:underline">
          Full board →
        </button>
      </div>
      <div className="flex flex-col gap-[7px]">
        {slice.map((r) => {
          const you = r.rank === rank;
          return (
            <div
              key={r.rank}
              className={cn(
                'flex items-center gap-[11px] rounded-[11px] px-3 py-2.5',
                you
                  ? 'border border-lime/35 bg-[linear-gradient(90deg,rgba(198,255,61,.16),rgba(198,255,61,.03))]'
                  : 'bg-white/[.03]'
              )}
            >
              <span
                className={cn('w-[18px] text-[13px] font-bold', you ? 'text-lime' : 'text-ink/50')}
              >
                {r.rank}
              </span>
              <div
                className="h-7 w-7 flex-none rounded-[8px]"
                style={{ background: avatarColor(r.rank) }}
              />
              <span className={cn('flex-1 truncate text-[13px] font-semibold', you && 'text-lime')}>
                {r.displayName}
              </span>
              <span
                className={cn('text-[13.5px] font-bold', you ? 'text-lime' : 'text-ink/80')}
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

// ── Eliminated / cooldown state ──
function EliminatedView({ enrollment, cooldownUntil }) {
  const navigate = useNavigate();
  const until = cooldownUntil ?? enrollment?.cooldownUntil;
  const daysLeft = daysUntil(until);
  const elapsed = Math.max(0, COOLDOWN_DAYS - daysLeft);
  const pct = Math.min(100, Math.round((elapsed / COOLDOWN_DAYS) * 100));
  const standing = enrollment ? Math.round(enrollment.standing) : null;
  const phase = enrollment?.currentPhase;

  return (
    <div className="mx-auto flex max-w-[420px] flex-col items-center pt-6 text-center md:pt-10">
      <div className="mb-5 grid h-[84px] w-[84px] place-items-center rounded-[26px] border border-danger/40 bg-[linear-gradient(145deg,rgba(255,90,110,.25),rgba(255,90,110,.08))] text-[42px]">
        💀
      </div>
      <div className="text-[27px] font-bold tracking-[-.5px] text-danger">Eliminated</div>
      <div className="mt-2 max-w-[300px] text-[13.5px] leading-[1.55] text-ink/60">
        {standing != null ? (
          <>
            Your run froze at <b className="text-ink">standing {standing}</b>
            {phase ? (
              <>
                {' '}
                in <b className="text-ink">Phase {phase}</b>
              </>
            ) : null}{' '}
            and is sliding down the board.
          </>
        ) : (
          <>Your last run ended. The board rewards who comes back — not who never fell.</>
        )}
      </div>

      <div className="mt-7 w-full rounded-[18px] border border-white/10 bg-white/[.05] p-[22px]">
        <div className="text-[11px] font-medium uppercase tracking-[1.5px] text-ink/50">
          Cooldown · reboot in
        </div>
        <div className="my-2 flex items-baseline justify-center gap-1.5">
          <span className="text-[52px] font-bold leading-none text-lime">{daysLeft}</span>
          <span className="text-[16px] font-semibold text-ink/60">
            day{daysLeft === 1 ? '' : 's'}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-[5px] bg-white/10">
          <div
            className="h-full rounded-[5px] bg-[linear-gradient(90deg,#7ce000,#c6ff3d)]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-2.5 text-[11.5px] text-ink/45">
          Back in the arena on <b className="text-ink/70">{formatShortDate(until)}</b> · fresh from
          Phase 1, Day 1
        </div>
      </div>

      <div className="mt-3.5 w-full rounded-[14px] border border-white/[.08] bg-white/[.04] px-[18px] py-[15px] text-left text-[12.5px] leading-[1.5] text-ink/60">
        Every run resets you to the start. The board rewards who comes back — not who never fell.
      </div>

      <Button
        variant="ghost"
        onClick={() => navigate('/leaderboard')}
        className="mt-6 w-full rounded-[14px]"
      >
        See where you froze →
      </Button>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="grid gap-5 md:grid-cols-[1.6fr_1fr]">
      <div className="flex flex-col gap-5">
        <div className="ec-card h-40 animate-pulse rounded-[20px]" />
        <div className="ec-card h-24 animate-pulse rounded-[20px]" />
        <div className="ec-card h-32 animate-pulse rounded-[20px]" />
      </div>
      <div className="ec-card h-64 animate-pulse rounded-[20px]" />
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { enrollment, enrollmentLoading, setEnrollment } = useOutletContext();
  const [checkins, setCheckins] = useState([]);
  const [board, setBoard] = useState([]);

  const isActive = enrollment && enrollment.status === 'active';
  const isCooldown = enrollment && enrollment.status === undefined && enrollment.cooldownUntil;
  const isEliminated = enrollment && enrollment.eliminated;

  const loadBoardFor = useCallback(async (track) => {
    try {
      setBoard(await api.leaderboard({ track }));
    } catch {
      setBoard([]);
    }
  }, []);

  // No run at all (and not in cooldown) -> send them to Enroll.
  useEffect(() => {
    if (!enrollmentLoading && enrollment === null) navigate('/enroll', { replace: true });
  }, [enrollmentLoading, enrollment, navigate]);

  // With an active run, load its check-ins + the board (for rank + history).
  useEffect(() => {
    if (!isActive) return;
    let alive = true;
    (async () => {
      const [history] = await Promise.all([
        api.checkinHistory().catch(() => []),
        loadBoardFor(enrollment.track),
      ]);
      if (alive) setCheckins(history);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, enrollment?.id, enrollment?.track, enrollment?.currentDay, loadBoardFor]);

  // After a check-in: update the shared enrollment (keeps the sidebar chip fresh),
  // merge the returned check-in, and refresh the board.
  function onCheckinResult({ checkin, enrollment: fresh }) {
    setEnrollment(fresh);
    if (fresh.eliminated) return;
    setCheckins((prev) => {
      const rest = prev.filter((c) => !(c.dayNumber === checkin.dayNumber && c.task === checkin.task));
      return [...rest, checkin];
    });
    loadBoardFor(fresh.track);
  }

  // Rank + neighbour derived from the board (matched by display name).
  const myRow = board.find((r) => r.displayName === user?.displayName);
  const rank = myRow?.rank ?? null;
  const aboveRow = rank ? board.find((r) => r.rank === rank - 1) : null;
  const rankInfo = rank
    ? { rank, above: aboveRow ? { name: aboveRow.displayName, standing: aboveRow.standing } : null }
    : null;

  if (enrollmentLoading || enrollment === undefined) return <Skeleton />;
  if (isCooldown) return <EliminatedView cooldownUntil={enrollment.cooldownUntil} />;
  if (isEliminated) return <EliminatedView enrollment={enrollment} />;
  if (!isActive) return <Skeleton />; // transient: about to redirect to /enroll

  return (
    <>
      {/* Header */}
      <div className="mb-6 flex items-end justify-between">
        <div>
          <div className="text-[12px] font-medium uppercase tracking-[1.5px] text-ink/50">
            Your run
          </div>
          <h1 className="mt-1 text-[24px] font-bold tracking-[-.5px] md:text-[28px]">
            {TRACK_BY_ID[enrollment.track]?.label ?? enrollment.track} · Phase{' '}
            {enrollment.currentPhase}
          </h1>
        </div>
        <div className="text-right">
          <div className="text-[12px] font-medium text-ink/50">Day</div>
          <div className="text-[26px] font-bold text-lime">
            {enrollment.currentDay}
            <span className="text-[15px] text-ink/40"> / 90</span>
          </div>
        </div>
      </div>

      {/* Two-column grid (desktop) */}
      <div className="grid gap-5 md:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col gap-5">
          <RankHero enrollment={enrollment} rankInfo={rankInfo} />
          <PhaseProgress enrollment={enrollment} />
          <CheckInWidget enrollment={enrollment} checkins={checkins} onResult={onCheckinResult} />
          <HistoryStrip enrollment={enrollment} checkins={checkins} />
        </div>
        <div className="flex flex-col gap-5">
          <ShieldsCard enrollment={enrollment} />
          <MiniLeaderboard rows={board} rank={rank} onOpen={() => navigate('/leaderboard')} />
        </div>
      </div>
    </>
  );
}
