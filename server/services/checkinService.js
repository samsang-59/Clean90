// Service — check-in business logic. [P3]
import { todayTZ, addDays, dayNumber, computeStreak } from '../core/time.js';
import { tasksForTrack, phaseForDay, phaseDayRange, graceFor, TOTAL_DAYS } from '../engine/phases.js';
import * as enrollmentRepository from '../repositories/enrollmentRepository.js';
import * as checkinRepository from '../repositories/checkinRepository.js';
import { withTransaction } from '../repositories/transaction.js';
import { enrollmentState } from './enrollmentService.js';

export class NoActiveEnrollmentError extends Error {}
export class TaskNotInTrackError extends Error {}
export class OutOfRangeError extends Error {}

// Row -> API Checkin shape (camelCase; 05-schemas.md).
function shapeCheckin(c) {
  return {
    id: c.id,
    dayNumber: c.day_number,
    date: c.date,
    task: c.task,
    status: c.status,
    source: c.source,
    note: c.note ?? null,
  };
}

// submitCheckin -> log today's status for one task: upsert the check-in, then
// recount the task's off-days in the current phase — over budget eliminates
// the whole run, otherwise the run advances (and completes at day 90).
export function submitCheckin({ userId, task, status, note }) {
  const e = enrollmentRepository.findActiveByUserId(userId);
  if (!e) throw new NoActiveEnrollmentError('No active enrollment');

  // business rule the schema can't express: the task must belong to this run's track
  if (!tasksForTrack(e.track).includes(task)) {
    throw new TaskNotInTrackError(`Task '${task}' is not part of your ${e.track} run`);
  }

  const today = todayTZ();
  const day = dayNumber(e.start_date, today);
  // also the DB's CHECK (day_number BETWEEN 1 AND 90) — rejected here first,
  // with a friendly 400 instead of a constraint error.
  if (day < 1 || day > TOTAL_DAYS) {
    throw new OutOfRangeError('This run is outside its 90-day window');
  }

  // ONE transaction: the check-in row and the enrollment state it implies are
  // written together or not at all. A crash between them used to leave
  // current_day/current_streak disagreeing with the check-ins they were derived
  // from, and nothing self-heals that (findings §4).
  withTransaction(() => {
    checkinRepository.upsert(e.id, day, today, task, status, note ?? null);

    // recount this task's off-days in today's phase; over budget -> eliminate the whole run
    const phase = phaseForDay(day);
    const [firstDay, lastDay] = phaseDayRange(phase);
    const used = checkinRepository.countOffInPhase(e.id, task, firstDay, lastDay, day);

    if (used > graceFor(phase)) {
      enrollmentRepository.eliminateAfterCheckin({
        id: e.id,
        currentDay: day,
        eliminatedAt: today,
        cooldownUntil: addDays(today, 14),
      });
    } else {
      const checkins = checkinRepository.findAllByEnrollmentId(e.id);
      const streak = computeStreak(e, checkins, day);
      const completed = day === TOTAL_DAYS;
      enrollmentRepository.advanceAfterCheckin({
        id: e.id,
        currentDay: day,
        currentStreak: streak,
        status: completed ? 'completed' : 'active',
        completedAt: completed ? today : e.completed_at,
      });
    }
  });

  const fresh = enrollmentRepository.findById(e.id);
  const checkin = checkinRepository.findOne(e.id, day, task);
  return { checkin: shapeCheckin(checkin), enrollment: enrollmentState(fresh) };
}

// getCheckinHistory -> this run's check-ins for the calendar view.
export function getCheckinHistory(userId) {
  const e = enrollmentRepository.findActiveByUserId(userId);
  if (!e) throw new NoActiveEnrollmentError('No active enrollment');
  return checkinRepository.findAllByEnrollmentId(e.id).map(shapeCheckin);
}
