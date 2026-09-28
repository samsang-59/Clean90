// Boundary schemas for the auth routes (Doc 05).
//
// A validator checks SHAPE ONLY: presence, type, format, length, enum
// membership. It runs before any controller.
//
// It explicitly does NOT:
//   - check uniqueness (needs a DB lookup -> service)
//   - check authorization (needs the token + the row -> controller)
//
// .strict() on every schema so unknown fields are REJECTED rather than
// silently ignored — a request must not be able to smuggle in a field we
// didn't expect.
import { z } from 'zod';

/**
 * POST /api/v1/auth/register  (Doc 05)
 *
 *   email        required, valid email format
 *   username     OPTIONAL — the user's real/full name, and NOT unique
 *                (two real people are legitimately both called Sangram)
 *   password     required, min 8 characters
 *   display_name required, length 3-30 — the public leaderboard handle
 *
 * Uniqueness of email and display_name is NOT checked here: that needs a
 * database lookup, so it belongs to the service plus the DB's unique indexes.
 */
export const registerSchema = z.object({
  email: z.string().email(),
  username: z.string().optional(),
  password: z.string().min(8),
  display_name: z.string().min(3).max(30)
}).strict();

/**
 * POST /api/v1/auth/login  (Doc 05)
 *
 *   email     required, valid email format
 *   password  required, NON-EMPTY — deliberately NOT min-8
 *
 * Why not min-8: login VERIFIES a credential, it does not set policy. If it
 * re-enforced the password rule, a 7-character attempt would come back as a
 * field-level validation error — which tells an attacker their guess was
 * rejected by the FORM rather than by the credential check, and leaks that the
 * policy is 8+. Every wrong password must fail identically, via the generic
 * 401 from the service.
 */
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
}).strict();
