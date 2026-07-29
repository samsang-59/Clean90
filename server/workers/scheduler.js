// Daily scheduler — Phase 3. Wraps services/rollover.js with node-cron.
// Runs ROLLOVER_CRON (default 00:05) in ROLLOVER_TZ; on tick calls runRollover(),
// which finalizes yesterday's un-logged days and checks eliminations.
import cron from 'node-cron';
import { config } from '../core/config.js';
import { runRollover } from '../services/rollover.js';
import { todayTZ } from '../core/time.js';

export function startScheduler() {
  const job = cron.schedule(
    config.rolloverCron,
    () => {
      const forDate = todayTZ();
      console.log(`[rollover] tick for ${forDate}`);
      Promise.resolve()
        .then(() => runRollover(forDate))
        .catch((err) => console.error('[rollover] failed:', err.message));
    },
    { timezone: config.rolloverTz }
  );
  console.log(`[scheduler] rollover scheduled '${config.rolloverCron}' (${config.rolloverTz})`);
  return job;
}
