// Auth routes — public. (Doc 04)
//
// These are the doorway that ISSUES tokens, so they cannot themselves require
// one: a login that needed a token would be a door whose key is inside the
// room. No requireAuth here.
//
// Register and login are distinct operations, so they get distinct routes
// rather than one catch-all endpoint with a mode flag.
//
// Mounted at /api/v1/auth, so the paths below are relative to that.
import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import { validate } from '../validators/validate.js';
import { registerSchema, loginSchema } from '../validators/authValidator.js';

const router = Router();
router.post('/register' , validate(registerSchema) , authController.register);
router.post('/login' , validate(loginSchema) , authController.login);

// TODO — wire the two routes.
//
// Each one is: router.post(path, validate(schema), controllerFunction)
//
// The order matters: validate() runs FIRST and returns 400 on a malformed body,
// so the controller is only ever reached with input of the right shape.
//
//   POST /register  -> registerSchema -> authController.register
//   POST /login     -> loginSchema    -> authController.login

export default router;
