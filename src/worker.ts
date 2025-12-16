import TranscriptionWorker from './worker/transcriptionWorker';
import TTSWorker from './worker/ttsWorker';
import { logger } from './utils/logger';

let transcriptionWorker: TranscriptionWorker;
let ttsWorker: TTSWorker;

// Start the workers
const startWorker = async () => {
  try {
    logger.info('Starting transcription and TTS workers...');
    
    transcriptionWorker = new TranscriptionWorker();
    ttsWorker = new TTSWorker();
    
    logger.info('Workers started successfully');
    
    // Handle graceful shutdown
    const gracefulShutdown = async (signal: string) => {
      logger.info(`Received ${signal}, shutting down workers...`);
      
      try {
        await Promise.all([
          transcriptionWorker.shutdown(),
          ttsWorker.shutdown(),
        ]);
        logger.info('Workers shutdown complete');
        process.exit(0);
      } catch (error) {
        logger.error('Error during workers shutdown', { error });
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

export { transcriptionWorker, ttsWorker };
