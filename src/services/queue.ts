import { Queue, Worker, QueueScheduler, JobsOptions } from 'bullmq';
import Redis from 'ioredis';
import config from '../config';
import { JobData } from '../types';
import { logger, createJobLogger } from '../utils/logger';

export class QueueService {
  private static connection = new Redis(config.REDIS_URL);
  private static transcriptionQueue = new Queue('transcription', {
    connection: this.connection,
  });
  private static scheduler = new QueueScheduler('transcription', {
    connection: this.connection,
  });

  /**
   * Add transcription job to queue
   */
  static async addTranscriptionJob(
    jobData: JobData,
    options?: JobsOptions
  ): Promise<string> {
    const jobLogger = createJobLogger(jobData.jobId);

    try {
      jobLogger.info('Adding transcription job to queue', { jobData });

      const job = await this.transcriptionQueue.add(
        'processTranscription',
        jobData,
        {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
          removeOnComplete: 10,
          removeOnFail: 50,
          ...options,
        }
      );

      jobLogger.info('Transcription job added to queue', { jobId: job.id });
      return job.id!;
    } catch (error) {
      jobLogger.error('Failed to add transcription job to queue', { error });
      throw error;
    }
  }

  /**
   * Get job status
   */
  static async getJobStatus(jobId: string) {
    try {
      const job = await this.transcriptionQueue.getJob(jobId);
      if (!job) {
        return null;
      }

      return {
        id: job.id,
        name: job.name,
        data: job.data,
        progress: job.progress,
        processedOn: job.processedOn,
        finishedOn: job.finishedOn,
        failedReason: job.failedReason,
        returnvalue: job.returnvalue,
        attemptsMade: job.attemptsMade,
        opts: job.opts,
        status: await job.getState(),
      };
    } catch (error) {
      logger.error('Failed to get job status', { jobId, error });
      throw error;
    }
  }

  /**
   * Get queue statistics
   */
  static async getQueueStats() {
    try {
      const [waiting, active, completed, failed] = await Promise.all([
        this.transcriptionQueue.getWaiting(),
        this.transcriptionQueue.getActive(),
        this.transcriptionQueue.getCompleted(),
        this.transcriptionQueue.getFailed(),
      ]);

      return {
        waiting: waiting.length,
        active: active.length,
        completed: completed.length,
        failed: failed.length,
      };
    } catch (error) {
      logger.error('Failed to get queue stats', { error });
      throw error;
    }
  }

  /**
   * Clean completed and failed jobs
   */
  static async cleanQueue() {
    try {
      const { 0: cleaned } = await this.transcriptionQueue.clean(24 * 60 * 60 * 1000, 'completed');
      const { 0: failedCleaned } = await this.transcriptionQueue.clean(24 * 60 * 60 * 1000, 'failed');

      logger.info('Queue cleaned', { 
        completedCleaned: cleaned.length, 
        failedCleaned: failedCleaned.length 
      });

      return {
        completedCleaned: cleaned.length,
        failedCleaned: failedCleaned.length,
      };
    } catch (error) {
      logger.error('Failed to clean queue', { error });
      throw error;
    }
  }

  /**
   * Shutdown queue service
   */
  static async shutdown() {
    try {
      await this.transcriptionQueue.close();
      await this.scheduler.close();
      await this.connection.quit();
      logger.info('Queue service shutdown complete');
    } catch (error) {
      logger.error('Error during queue shutdown', { error });
      throw error;
    }
  }

  /**
   * Get Redis connection (for Worker)
   */
  static getConnection(): Redis {
    return this.connection;
  }
}

export default QueueService;
