// Time helpers — server-timezone (Asia/Kolkata) calendar-date logic.
// CRITICAL (02-models §1): all day-boundary / cooldown math uses these, NOT SQLite
// datetime('now') (which is UTC). Dates are 'YYYY-MM-DD' strings.
//
//   todayTZ()                      -> today's date in the server TZ          [Phase 2]
//   addDays(date, n)               -> date + n days (cooldown = +14)         [Phase 2]
//   dayNumber(startDate, date)     -> 1 + whole days between                 [Phase 3]
//   isRestDay(enrollment, date)    -> true if date's weekday is in rest_days [Phase 3]
//   dayIsCompliant(enrollment, day, checkins) -> every EXPECTED task 'done'  [Phase 3]
import { config } from './config.js';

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

// TODO(Phase 3): the daily-loop helpers, used by check-ins + rollover.
export function dayNumber(/* startDate, date */) { return 0; }
export function isRestDay(/* enrollment, date */) { return false; }
export function dayIsCompliant(/* enrollment, day, checkins */) { return false; }
