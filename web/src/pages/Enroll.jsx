// Enroll page — Phase 5. Pick a track (+ routine/rest days for workout/all) and start
// a run (docs/design — Enroll / M2). One active run at a time; cooldown blocks a restart.
// Uses the shared enrollment from the layout: an active run shows a clear notice (not a
// silent redirect), cooldown shows a banner, otherwise the picker.
import { useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '../components/ui/Button.jsx';
import { api } from '../lib/api.js';
import { TRACKS, TRACK_BY_ID, WEEKDAYS, MAX_REST_DAYS } from '../lib/constants.js';
import { cn, errorMessage, formatShortDate } from '../lib/utils.js';

function CooldownBanner({ until }) {
  return (
    <div className="rounded-[18px] border border-danger/40 bg-[linear-gradient(145deg,rgba(255,90,110,.12),rgba(255,90,110,.02))] p-6">
      <div className="text-[11px] font-semibold uppercase tracking-[1.5px] text-danger">
        In cooldown
      </div>
      <div className="mt-2 text-[15px] font-medium text-ink/80">
        You were eliminated recently. A new run unlocks on{' '}
        <b className="text-ink">{formatShortDate(until)}</b>.
      </div>
      <div className="mt-1 text-[12.5px] text-ink/50">
        The board rewards who comes back — not who never fell.
      </div>
    </div>
  );
}

// Shown when the user already has an active run (one run at a time).
function ActiveRunNotice({ enrollment, onGo }) {
  const label = TRACK_BY_ID[enrollment.track]?.label ?? enrollment.track;
  return (
    <div className="rounded-[18px] border border-lime/30 bg-[linear-gradient(145deg,rgba(198,255,61,.12),rgba(198,255,61,.02))] p-6">
      <div className="text-[11px] font-semibold uppercase tracking-[1.5px] text-lime">
        Run in progress
      </div>
      <div className="mt-2 text-[15px] font-medium text-ink/85">
        You already have an active run — <b className="text-ink">{label}</b>, Day{' '}
        {enrollment.currentDay} of 90. Only one run at a time.
      </div>
      <div className="mt-1 text-[12.5px] text-ink/55">
        Finish or get eliminated before starting a new gauntlet.
      </div>
      <Button className="mt-4" onClick={onGo}>
        Go to your dashboard →
      </Button>
    </div>
  );
}

export default function Enroll() {
  const navigate = useNavigate();
  const { enrollment, enrollmentLoading, reloadEnrollment } = useOutletContext();
  const [selectedTrack, setSelectedTrack] = useState('no_sugar');
  const [routineMode, setRoutineMode] = useState('guided');
  const [restDays, setRestDays] = useState(['sun']);
  const [submitting, setSubmitting] = useState(false);

  const track = useMemo(() => TRACKS.find((t) => t.id === selectedTrack), [selectedTrack]);
  const showWorkoutOpts = track?.needsRoutineMode;

  const hasActiveRun = enrollment && enrollment.status === 'active';
  const inCooldown = enrollment && enrollment.status === undefined && enrollment.cooldownUntil;

  function toggleRestDay(id) {
    setRestDays((prev) => {
      if (prev.includes(id)) return prev.filter((d) => d !== id);
      if (prev.length >= MAX_REST_DAYS) return prev;
      return [...prev, id];
    });
  }

  async function start() {
    if (submitting) return;
    setSubmitting(true);
    try {
      const payload = { track: selectedTrack };
      if (showWorkoutOpts) {
        payload.routineMode = routineMode;
        if (restDays.length) payload.restDays = restDays;
      }
      await api.enroll(payload);
      await reloadEnrollment();
      toast.success(`Run started · ${track.label}`);
      navigate('/', { replace: true });
    } catch (err) {
      if (err?.code === 'ACTIVE_EXISTS') {
        toast.info('You already have an active run');
        await reloadEnrollment();
      } else if (err?.code === 'IN_COOLDOWN') {
        toast.error('You are in cooldown after an elimination');
        await reloadEnrollment();
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-[820px]">
      <div className="text-[12px] font-medium uppercase tracking-[1.5px] text-ink/50">🎯 New run</div>
      <h1 className="mb-1.5 mt-1 text-[26px] font-bold tracking-[-.5px] md:text-[28px]">
        Choose your gauntlet
      </h1>
      <p className="mb-6 text-[13.5px] text-ink/55">
        One active run at a time · 9 phases · 90 days · grace shrinks to zero by Phase 6.
      </p>

      {enrollmentLoading ? (
        <div className="ec-card h-40 animate-pulse rounded-[18px]" />
      ) : hasActiveRun ? (
        <ActiveRunNotice enrollment={enrollment} onGo={() => navigate('/')} />
      ) : inCooldown ? (
        <CooldownBanner until={enrollment.cooldownUntil} />
      ) : (
        <>
          {/* Track cards */}
          <div className="grid grid-cols-1 gap-[13px] sm:grid-cols-2">
            {TRACKS.map((t) => {
              const sel = selectedTrack === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedTrack(t.id)}
                  className={cn(
                    'rounded-[16px] p-4 text-left transition-all',
                    sel
                      ? 'border border-lime/50 bg-[linear-gradient(145deg,rgba(198,255,61,.13),rgba(198,255,61,.03))]'
                      : 'border border-white/10 bg-white/[.04] hover:border-white/20'
                  )}
                >
                  <div className="flex items-center gap-3.5">
                    <div className="grid h-[46px] w-[46px] flex-none place-items-center rounded-[14px] bg-white/[.07] text-[23px]">
                      {t.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[16px] font-bold">{t.label}</span>
                        <span
                          className="rounded-[5px] bg-white/[.08] px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-[1px]"
                          style={{ color: t.tagColor }}
                        >
                          {t.tag}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[12px] text-ink/55">{t.desc}</div>
                    </div>
                    <div
                      className={cn(
                        'grid h-[23px] w-[23px] flex-none place-items-center rounded-full text-[12px] text-[#101010]',
                        sel ? 'bg-lime' : 'border-[1.5px] border-white/25'
                      )}
                    >
                      {sel ? '✓' : ''}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Workout options (workout / all) */}
          {showWorkoutOpts && (
            <div className="mt-[18px] grid grid-cols-1 gap-6 rounded-[18px] border border-white/10 bg-white/[.05] p-5 sm:grid-cols-2">
              <div>
                <div className="mb-3 text-[12.5px] font-semibold uppercase tracking-[.5px] text-ink/70">
                  Workout routine
                </div>
                <div className="flex gap-2.5">
                  {[
                    { id: 'guided', label: 'Guided', sub: 'app prescribes it' },
                    { id: 'own', label: 'My own', sub: 'just track it' },
                  ].map((m) => {
                    const on = routineMode === m.id;
                    return (
                      <button
                        key={m.id}
                        onClick={() => setRoutineMode(m.id)}
                        className={cn(
                          'flex-1 rounded-xl py-2.5 text-[13px] font-bold leading-[1.15] transition-colors',
                          on
                            ? 'border border-lime/50 bg-lime/[.12] text-lime'
                            : 'border border-white/10 bg-white/[.04] text-ink/70 hover:border-white/20'
                        )}
                      >
                        {m.label}
                        <div className="mt-0.5 text-[11px] font-medium opacity-70">{m.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2.5 text-[12.5px] font-semibold uppercase tracking-[.5px] text-ink/70">
                  Rest days{' '}
                  <span className="font-medium normal-case text-ink/45">· up to 2, no penalty</span>
                </div>
                <div className="flex gap-1.5">
                  {WEEKDAYS.map((w) => {
                    const on = restDays.includes(w.id);
                    const full = restDays.length >= MAX_REST_DAYS && !on;
                    return (
                      <button
                        key={w.id}
                        onClick={() => toggleRestDay(w.id)}
                        disabled={full}
                        className={cn(
                          'aspect-square flex-1 rounded-[11px] text-[13px] font-bold transition-colors',
                          on
                            ? 'bg-accent-gradient text-[#101010]'
                            : full
                              ? 'cursor-not-allowed border border-white/10 bg-white/[.04] text-ink/[.28]'
                              : 'border border-white/10 bg-white/[.04] text-ink/70 hover:border-white/20'
                        )}
                      >
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <Button
            onClick={start}
            size="lg"
            disabled={submitting}
            className="mt-[22px] w-full sm:w-auto"
          >
            {submitting ? 'Starting…' : `Start ${track.label} →`}
          </Button>
        </>
      )}
    </div>
  );
}
