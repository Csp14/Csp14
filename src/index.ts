import { config } from 'dotenv';
import { VideoComposerWorker } from './services/video-composer-worker';
import { ApiServer } from './services/api-server';
import pino from 'pino';

config();

const logger = pino({ name: 'video-composer-main' });

// Global error handlers
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection', { reason, promise });
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception', { error });
  process.exit(1);
});

process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM, shutting down gracefully');
  await shutdown();
});

process.on('SIGINT', async () => {
  logger.info('Received SIGINT, shutting down gracefully');
  await shutdown();
});

let worker: VideoComposerWorker | null = null;
let apiServer: ApiServer | null = null;

async function initialize(): Promise<void> {
  try {
    // Check environment variables
    const requiredEnvVars = [
      'DATABASE_URL',
      'REDIS_HOST',
      'REDIS_PORT',
      'AWS_ACCESS_KEY_ID',
      'AWS_SECRET_ACCESS_KEY',
      'AWS_REGION',
      'S3_BUCKET_NAME',
    ];

    const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);
    if (missingVars.length > 0) {
      logger.warn('Missing environment variables', { missing: missingVars });
    }

    // Initialize services
    const runWorker = process.env.RUN_WORKER !== 'false';
    const runApi = process.env.RUN_API !== 'false';

    if (runWorker) {
      worker = new VideoComposerWorker();
      await worker.initialize();
      logger.info('Video composer worker initialized');
    }

    if (runApi) {
      apiServer = new ApiServer();
      const port = parseInt(process.env.API_PORT || '3000');
      await apiServer.start(port);
      logger.info(`API server started on port ${port}`);
    }

    if (!runWorker && !runApi) {
      throw new Error('At least one service (worker or API) must be enabled');
    }

  } catch (error) {
    logger.error('Failed to initialize services', { error });
    throw error;
  }
}

async function shutdown(): Promise<void> {
  try {
    logger.info('Shutting down services...');

    if (worker) {
      await worker.shutdown();
      logger.info('Worker shut down successfully');
    }

    if (apiServer) {
      await apiServer.stop();
      logger.info('API server shut down successfully');
    }

    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown', { error });
    process.exit(1);
  }
}

// Start the application
initialize()
  .then(() => {
    logger.info('Video composer system started successfully');
  })
  .catch(async (error) => {
    logger.error('Failed to start video composer system', { error });
    await shutdown();
  });
