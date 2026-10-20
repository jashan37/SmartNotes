import { logger } from '../utils/logger.js';

const INTERVAL_MS = 10 * 60 * 1000; // safely under Render's 15-minute idle limit
const TIMEOUT_MS = 30_000;

/**
 * Render's free plan puts a web service to sleep after 15 minutes without incoming requests,
 * and the next visitor waits about a minute while it wakes up. This visits the app's own public
 * address every 10 minutes, which counts as a visitor, so the app never falls asleep.
 * Staying awake all month uses 720-744 of the workspace's 750 free instance hours.
 * Returns a function that stops it.
 */
export function keepAwake(publicUrl) {
  const url = new URL('/api/health', publicUrl).href;

  const ping = async () => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) logger.warn(`Keep-awake ping got HTTP ${response.status}`);
    } catch (err) {
      logger.warn(`Keep-awake ping failed: ${err.message}`);
    }
  };

  const timer = setInterval(ping, INTERVAL_MS);
  timer.unref(); // never keeps the process alive on its own (e.g. during shutdown)
  logger.info(`Keep-awake: visiting ${url} every 10 minutes`);
  return () => clearInterval(timer);
}
