// CheckInWidget — Phase 5. Today's action per task: mark done / off (docs/design —
// check-in card). Single tracks show one prompt; ALL shows one per task. On a workout
// rest day the backend logs 'rest' and we show a rest state instead of buttons.
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { TASK_META } from '../lib/constants.js';
import { errorMessage } from '../lib/utils.js';

// Find today's check-in for a task (day_number === currentDay).
function todayFor(checkins, task, currentDay) {
  return checkins.find((c) => c.dayNumber === currentDay && c.task === task) ?? null;
}

function TaskRow({ task, existing, streak, submitting, onMark, single }) {
  const meta = TASK_META[task];
  const status = existing?.status;

  return (
    <div className={single ? '' : 'rounded-[16px] border border-white/[.06] bg-white/[.03] p-4'}>
      <div className="mb-1 text-[17px] font-bold">{meta.question}</div>
      {single && (
        <div className="mb-4 text-[12.5px] text-ink/50">
          Logs at midnight IST · one clean tap keeps your streak alive
        </div>
      )}

      {status === 'rest' ? (
        <div className="rounded-[14px] border border-white/10 bg-white/[.04] py-4 text-center text-[15px] font-semibold text-ink/60">
          Rest day 😴
        </div>
      ) : status === 'done' ? (
        <div className="animate-popIn rounded-[14px] border border-lime/35 bg-[linear-gradient(145deg,rgba(198,255,61,.16),rgba(198,255,61,.04))] py-4 text-center text-[15px] font-bold text-lime">
          ✓ Logged clean{single ? ` · streak now ${streak} 🔥` : ''}
        </div>
      ) : status === 'off' ? (
        <div className="flex items-center justify-between gap-3 rounded-[14px] border border-danger/35 bg-[linear-gradient(145deg,rgba(255,90,110,.14),rgba(255,90,110,.03))] px-4 py-3.5">
          <span className="text-[14px] font-bold text-danger">✕ Marked as slipped</span>
          <button
            onClick={() => onMark(task, 'done')}
            disabled={submitting}
            className="text-[12.5px] font-semibold text-lime hover:underline disabled:opacity-50"
          >
            Undo → clean
          </button>
        </div>
      ) : (
        <div className="flex gap-3">
          <button
            onClick={() => onMark(task, 'done')}
            disabled={submitting}
            className="ec-btn-primary flex-[2] rounded-[14px] py-[17px] text-[15px] font-bold disabled:opacity-60"
          >
            ✓ Clean · +1 streak
          </button>
          <button
            onClick={() => onMark(task, 'off')}
            disabled={submitting}
            className="ec-btn-ghost flex-1 rounded-[14px] py-[17px] text-[14px] font-semibold disabled:opacity-60"
          >
            ✕ Slipped
          </button>
        </div>
      )}
    </div>
  );
}

export function CheckInWidget({ enrollment, checkins, onResult }) {
  const [submitting, setSubmitting] = useState(false);
  const tasks = enrollment.grace ? Object.keys(enrollment.grace) : [enrollment.track];
  const single = tasks.length === 1;

  async function onMark(task, status) {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await api.checkin({ task, status });
      onResult(res);
      if (res.enrollment.eliminated) toast.error('That slip ended your run');
      else if (status === 'done') toast.success('Logged clean 🔥');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="ec-card rounded-[20px] p-6">
      {!single && (
        <div className="mb-4 text-[11px] font-semibold uppercase tracking-[1.5px] text-ink/55">
          Today · check in each task
        </div>
      )}
      <div className={single ? '' : 'flex flex-col gap-3'}>
        {tasks.map((task) => (
          <TaskRow
            key={task}
            task={task}
            existing={todayFor(checkins, task, enrollment.currentDay)}
            streak={enrollment.currentStreak}
            submitting={submitting}
            onMark={onMark}
            single={single}
          />
        ))}
      </div>
    </div>
  );
}

export default CheckInWidget;
