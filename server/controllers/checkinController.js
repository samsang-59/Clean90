// Controller — bridges HTTP req/res to the check-in service. No SQL, no
// business rules here.
import * as checkinService from '../services/checkinService.js';

export function submitCheckin(req, res, next) {
  try {
    const result = checkinService.submitCheckin({ userId: req.user.id, ...req.validated });
    res.json(result);
  } catch (err) {
    if (err instanceof checkinService.NoActiveEnrollmentError) {
      return res.status(404).json({ error: err.message, code: 'NO_ACTIVE_ENROLLMENT' });
    }
    if (err instanceof checkinService.TaskNotInTrackError) {
      return res.status(400).json({ error: err.message, code: 'TASK_NOT_IN_TRACK' });
    }
    if (err instanceof checkinService.OutOfRangeError) {
      return res.status(400).json({ error: err.message, code: 'OUT_OF_RANGE' });
    }
    next(err);
  }
}

export function getCheckins(req, res, next) {
  try {
    res.json(checkinService.getCheckinHistory(req.user.id));
  } catch (err) {
    if (err instanceof checkinService.NoActiveEnrollmentError) {
      return res.status(404).json({ error: err.message, code: 'NO_ACTIVE_ENROLLMENT' });
    }
    next(err);
  }
}
