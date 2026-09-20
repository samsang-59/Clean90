// Auth routes — Phase 1.  POST /register, POST /login, GET /me
// See docs/plans/03-controllers.md (AuthController) + 05-schemas.md.
import { Router } from 'express';
import { validate } from '../validators/validate.js';
import { registerInput, loginInput } from '../validators/authValidator.js';
import * as authController from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/register', validate(registerInput), authController.register);
router.post('/login', validate(loginInput), authController.login);
router.get('/me', requireAuth, authController.me);

export default router;
