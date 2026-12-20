import { createApp } from './app';
import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './db/mongoose';
import { startBlockchainEventSync } from './services/blockchain.service';
import { logger } from './utils/logger';

async function bootstrap(): Promise<void> {
  const app = createApp();

  try {
    await connectDatabase();
  } catch (error) {
    logger.warn(
      'Starting server without initial MongoDB connection; DB endpoints will return 503 until MongoDB is reachable',
      {
        error: error instanceof Error ? error.message : String(error),
      },
    );
  }

  const stopBlockchainSync = await startBlockchainEventSync();

  const server = app.listen(env.PORT, () => {
    logger.info(`BountyChain backend listening on http://localhost:${env.PORT}`);
  });

  let isShuttingDown = false;
  const shutdown = (signal: string): void => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.info(`Received ${signal}, shutting down gracefully`);
    stopBlockchainSync();

    const forceTimer = setTimeout(() => {
      logger.warn('Forced shutdown timeout reached; exiting process');
      process.exit(1);
    }, 10000);
    forceTimer.unref();

    server.close(async () => {
      try {
        await disconnectDatabase();
      } catch (err) {
        logger.error('Error disconnecting database during shutdown', {
          error: err instanceof Error ? err.message : String(err),
        });
      } finally {
        clearTimeout(forceTimer);
        process.exit(0);
      }
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled Promise Rejection', {
      error: reason instanceof Error ? reason.message : String(reason),
    });
  });
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught Exception', { error: err.message });
    shutdown('uncaughtException');
  });
}

bootstrap().catch((error) => {
  logger.error('Fatal backend bootstrap error', {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});
