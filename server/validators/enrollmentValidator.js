// Validators — enrollment input shape (05-schemas.md). [P2]
import { z } from 'zod';
import { hasWorkout, TRACKS, ROUTINE_MODES, WEEKDAYS } from '../engine/phases.js';
import { MAX_REST_DAYS } from '../services/trackService.js';

// Same vocabulary the DB's CHECK constraints enforce (models/enrollmentModel.js),
// read from engine/phases.js so request validation and the schema can't drift.
const TRACK = z.enum(TRACKS);
const ROUTINE = z.enum(ROUTINE_MODES);
const WEEKDAY = z.enum(WEEKDAYS);

export const enrollInput = z
  .object({
    track: TRACK,
    routineMode: ROUTINE.optional(),
    restDays: z.array(WEEKDAY).max(MAX_REST_DAYS).optional(),
  })
  // workout/all MUST choose guided vs own (00 §5b)
  .refine((v) => !hasWorkout(v.track) || !!v.routineMode, {
    message: 'routineMode is required for the workout and all tracks',
    path: ['routineMode'],
  })
  // food tracks have no routine and no rest days — reject the extras rather than ignore them
  .refine((v) => hasWorkout(v.track) || (v.routineMode === undefined && v.restDays === undefined), {
    message: 'routineMode and restDays are not allowed on no_sugar / no_junk',
    path: ['routineMode'],
  })
  .refine((v) => !v.restDays || new Set(v.restDays).size === v.restDays.length, {
    message: 'restDays must not contain duplicates',
    path: ['restDays'],
  });
