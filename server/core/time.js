// Time helpers — server-timezone (Asia/Kolkata) calendar-date logic.
// CRITICAL (02-models §1): all day-boundary / cooldown math uses these, NOT SQLite
// datetime('now') (which is UTC). Dates are 'YYYY-MM-DD' strings.
//
// TIMEZONE RULE (decided, findings §7): the camp runs on ONE shared calendar —
// config.rolloverTz — for every user worldwide. todayTZ() is therefore "today at
// camp", not "today where you are". A user far from that timezone can see a
// check-in land on the neighbouring camp day; that is accepted, because every
// participant is then judged by the identical day boundary and the nightly
// rollover has exactly one cutoff to run at. Per-user timezones (users.timezone
// + per-zone rollover) are explicitly out of scope for v1 — do NOT introduce a
// second notion of "today" anywhere in the codebase.
//
//   todayTZ()                      -> today's date in the server TZ          [Phase 2]
//   addDays(date, n)               -> date + n days (cooldown = +14)         [Phase 2]
//   dayNumber(startDate, date)     -> 1 + whole days between                 [Phase 3]
//   isRestDay(enrollment, date)    -> true if date's weekday is in rest_days [Phase 3]
//   dayIsCompliant(enrollment, day, checkins) -> every EXPECTED task 'done'  [Phase 3]
import { config } from './config.js';
// WEEKDAYS is in Date.getUTCDay() order (0=Sunday) and is the same list the
// WEEKDAY validator enum uses — one definition, in the domain engine.
import { tasksForTrack, WEEKDAYS } from '../engine/phases.js';

// 'en-CA' formats as YYYY-MM-DD, which is exactly our storage format.
const dateFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: config.rolloverTz,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Today's calendar date in the server timezone. This is "today" for the whole app.
export function todayTZ(now = new Date()) {
  return dateFmt.format(now);
}

// Pure date arithmetic on a 'YYYY-MM-DD' string. Uses UTC internally so DST can
// never shift the result — we're moving whole calendar days, not instants.
export function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}

// dayNumber(startDate, date) -> which day of the run `date` is (day 1 = start_date).
// Whole calendar days between the two 'YYYY-MM-DD' strings, + 1. UTC math so DST
// can't shift a boundary (we're counting dates, not instants).
export function dayNumber(startDate, date) {
  const toUTC = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUTC(date) - toUTC(startDate)) / 86400000) + 1;
}

// isRestDay(enrollment, date) -> true if `date`'s weekday is one of the run's
// rest_days (workout task excused that day). Food tracks have no rest days.
export function isRestDay(enrollment, date) {
  const rest = (enrollment.rest_days || '').split(',').filter(Boolean);
  if (rest.length === 0) return false;
  const [y, m, d] = date.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return rest.includes(weekday);
}

// dayIsCompliant(enrollment, day, checkins) -> was day `day` fully held?
// Every EXPECTED task must be 'done'. The workout task is NOT expected on a rest
// day (a 'rest' entry, or the date falling on a rest weekday, excuses it), so a
// rest day never breaks compliance/streak as long as the other tasks are done.
export function dayIsCompliant(enrollment, day, checkins) {
  const date = addDays(enrollment.start_date, day - 1);
  const byTask = {};
  for (const c of checkins) if (c.day_number === day) byTask[c.task] = c.status;
  for (const task of tasksForTrack(enrollment.track)) {
    if (task === 'workout' && (byTask.workout === 'rest' || isRestDay(enrollment, date))) {
      continue; // excused
    }
    if (byTask[task] !== 'done') return false;
  }
  return true;
}

// computeStreak(enrollment, checkins, upToDay) -> consecutive fully-compliant
// days ending at `upToDay` (0 once a non-compliant day is hit). Shared by the
// check-in submit path and the rollover engine so they can never disagree.
export function computeStreak(enrollment, checkins, upToDay) {
  let streak = 0;
  for (let d = upToDay; d >= 1; d--) {
    if (dayIsCompliant(enrollment, d, checkins)) streak++;
    else break;
  }
  return streak;
}
