// Service — enrollment business logic. [P2]
import { todayTZ } from '../core/time.js';
import { phaseForDay, phaseDayRange, graceFor, tasksForTrack, TOTAL_DAYS, hasWorkout } from '../engine/phases.js';
import { complianceRate, standingForRun } from './scoring.js';
import * as enrollmentRepository from '../repositories/enrollmentRepository.js';
import * as checkinRepository from '../repositories/checkinRepository.js';

export class ActiveExistsError extends Error {}
export class InCooldownError extends Error {
  constructor(message, cooldownUntil) {
    super(message);
    this.cooldownUntil = cooldownUntil;
  }
}

const restDaysArray = (s) => (s ? s.split(',').filter(Boolean) : []);

// Per-task grace for the CURRENT phase. 'rest' is not 'off', so rest days never
// eat grace. Grace resets each phase automatically because we only count days
// inside the current phase's range.
function graceForRun(e) {
  const phase = phaseForDay(e.current_day);
  const [firstDay, lastDay] = phaseDayRange(phase);
  const budget = graceFor(phase);
  const grace = {};
  for (const task of tasksForTrack(e.track)) {
    const used = checkinRepository.countOffInPhase(e.id, task, firstDay, lastDay, e.current_day);
    grace[task] = { used, budget, left: Math.max(0, budget - used) };
  }
  return grace;
}

// EnrollmentState (05-schemas.md). complianceRate + standing are derived on read
// (services/scoring.js) from this run's check-ins — same numbers the leaderboard shows.
export function enrollmentState(e) {
  const checkins = checkinRepository.findAllByEnrollmentId(e.id);
  return {
    id: e.id,
    track: e.track,
    status: e.status,
    routineMode: e.routine_mode,
    restDays: restDaysArray(e.rest_days),
    startDate: e.start_date,
    currentDay: e.current_day,
    currentPhase: phaseForDay(e.current_day),
    currentStreak: e.current_streak,
    grace: graceForRun(e),
    daysLeft: Math.max(0, TOTAL_DAYS - e.current_day),
    complianceRate: complianceRate(e, checkins),
    standing: standingForRun(e, checkins),
    cooldownUntil: e.cooldown_until ?? null,
    eliminated: e.status === 'eliminated',
  };
}

// enrollUser -> start (or restart) a run. Throws ActiveExistsError / InCooldownError
// for the controller to translate into 409 / 403.
export function enrollUser({ userId, track, routineMode, restDays }) {
  if (enrollmentRepository.findActiveByUserId(userId)) {
    throw new ActiveExistsError('You already have an active run');
  }

  // 14-day lockout after elimination
  const today = todayTZ();
  const lastElim = enrollmentRepository.findLatestEliminatedByUserId(userId);
  if (lastElim?.cooldown_until && lastElim.cooldown_until > today) {
    throw new InCooldownError('You are in cooldown after an elimination', lastElim.cooldown_until);
  }

  try {
    // food tracks store NULL for both extras
    const info = enrollmentRepository.insertEnrollment({
      userId,
      track,
      routineMode: hasWorkout(track) ? routineMode : null,
      restDays: hasWorkout(track) && restDays?.length ? restDays.join(',') : null,
      startDate: today,
    });
    const created = enrollmentRepository.findById(info.lastInsertRowid);
    return enrollmentState(created);
  } catch (err) {
    // partial unique index tripped — same rule as the explicit check above, races included
    if (String(err.message).includes('UNIQUE')) {
      throw new ActiveExistsError('You already have an active run');
    }
    throw err;
  }
}

// getMyEnrollment -> the dashboard's source of truth: the active run's state,
// or a cooldown notice, or null.
export function getMyEnrollment(userId) {
  const active = enrollmentRepository.findActiveByUserId(userId);
  if (active) return enrollmentState(active);

  const lastElim = enrollmentRepository.findLatestEliminatedByUserId(userId);
  const today = todayTZ();
  if (lastElim?.cooldown_until && lastElim.cooldown_until > today) {
    return { cooldownUntil: lastElim.cooldown_until };
  }
  return null;
}
