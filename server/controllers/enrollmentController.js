// Controller — bridges HTTP req/res to the enrollment service. No SQL, no
// business rules here.
import * as enrollmentService from '../services/enrollmentService.js';

export function enroll(req, res, next) {
  try {
    const result = enrollmentService.enrollUser({ userId: req.user.id, ...req.validated });
    res.status(201).json(result);
  } catch (err) {
    if (err instanceof enrollmentService.ActiveExistsError) {
      return res.status(409).json({ error: err.message, code: 'ACTIVE_EXISTS' });
    }
    if (err instanceof enrollmentService.InCooldownError) {
      return res
        .status(403)
        .json({ error: err.message, code: 'IN_COOLDOWN', cooldownUntil: err.cooldownUntil });
    }
    next(err);
  }
}

export function getMyEnrollment(req, res, next) {
  try {
    res.json(enrollmentService.getMyEnrollment(req.user.id));
  } catch (err) {
    next(err);
  }
}
