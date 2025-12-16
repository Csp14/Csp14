import TranscriptionWorker from './worker/transcriptionWorker';
import { logger } from './utils/logger';

let worker: TranscriptionWorker;

// Start the worker
const startWorker = async () => {
  try {
    logger.info('Starting transcription worker...');
    
    worker = new TranscriptionWorker();
    
    logger.info('Transcription worker started successfully');
    
    // Handle graceful shutdown
    const gracefulShutdown = async (signal: string) => {
      logger.info(`Received ${signal}, shutting down worker...`);
      
      try {
        await worker.shutdown();
        logger.info('Worker shutdown complete');
        process.exit(0);
      } catch (error) {
        logger.error('Error during worker shutdown', { error });
        process.exit(1);
      }
    };
    
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    
    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught exception in worker', { error, stack: error.stack });
      process.exit(1);
    });
    
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled promise rejection in worker', { reason, promise });
      process.exit(1);
    });
    
  } catch (error) {
    logger.error('Failed to start transcription worker', { error });
    process.exit(1);
  }
};

startWorker();

export default worker;
