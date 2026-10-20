import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { ensureFileIndexes } from './services/fileStorage.js';
import { logger } from './utils/logger.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function start() {
  try {
    await connectDB();
    await ensureFileIndexes();
  } catch (err) {
    logger.error(`Could not connect to MongoDB: ${err.message}`);
    process.exit(1);
  }

  const app = createApp();

  const server = app.listen(env.PORT, (err) => {
    if (err) {
      logger.error(`Could not start server on port ${env.PORT}: ${err.message}`);
      process.exit(1);
    }
    logger.info(`API ready on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  // Finish in-flight requests and close the database cleanly on Ctrl+C or a container stop.
  const shutdown = (signal) => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (reason) => {
  logger.error(reason instanceof Error ? reason : new Error(String(reason)));
});

process.on('uncaughtException', (err) => {
  logger.error(err);
  process.exit(1);
});

start();
