import { Queue } from 'bullmq';
import { v4 as uuidv4 } from 'uuid';
import pino from 'pino';

const logger = pino({ name: 'queue-service' });

export class QueueService {
  private queue: Queue;

  constructor() {
    this.queue = new Queue('video-composition', {
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD || undefined,
      },
      defaultJobOptions: {
        removeOnComplete: 10, // Keep last 10 completed jobs
        removeOnFail: 5,      // Keep last 5 failed jobs
        attempts: 3,          // Retry failed jobs 3 times
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
      },
    });
  }

  async addJob(jobId: string): Promise<void> {
    try {
      await this.queue.add('compose-video', { jobId }, {
        jobId,
        priority: 1,
        delay: 0,
      });
      
      logger.info(`Job ${jobId} added to queue successfully`);
    } catch (error) {
      logger.error(`Failed to add job ${jobId} to queue`, { error });
      throw new Error(`Queue operation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async getJobStatus(jobId: string): Promise<string | null> {
    try {
      const job = await this.queue.getJob(jobId);
      if (!job) {
        return null;
      }
      
      return job.finishedOn ? 'completed' : 
             job.failedReason ? 'failed' : 
             job.processedOn ? 'processing' : 'pending';
    } catch (error) {
      logger.error(`Failed to get job status for ${jobId}`, { error });
      return null;
    }
  }

  async getQueueStats(): Promise<{
    waiting: number;
    active: number;
    completed: number;
    failed: number;
  }> {
    try {
      const [
        waiting,
        active,
        completed,
        failed,
      ] = await Promise.all([
        this.queue.getWaiting(),
        this.queue.getActive(),
        this.queue.getCompleted(),
        this.queue.getFailed(),
      ]);

      return {
        waiting: waiting.length,
        active: active.length,
        completed: completed.length,
        failed: failed.length,
      };
    } catch (error) {
      logger.error('Failed to get queue stats', { error });
      return {
        waiting: 0,
        active: 0,
        completed: 0,
        failed: 0,
      };
    }
  }

  async cleanQueue(): Promise<void> {
    try {
      // Cleanup is handled by the queue's default job options
      logger.info('Queue cleanup completed');
    } catch (error) {
      logger.error('Failed to clean queue', { error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  async close(): Promise<void> {
    await this.queue.close();
  }
}
