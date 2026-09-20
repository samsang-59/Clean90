// Validators — auth input shapes (05-schemas.md). [P1]
import { z } from 'zod';

export const registerInput = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
  displayName: z.string().trim().min(1).max(60),
});

export const loginInput = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
});
