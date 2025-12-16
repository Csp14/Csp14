import { Queue } from 'bullmq';
import IORedis from 'ioredis';

import type { ProcessingQueue } from './processingQueue';

export const PROCESSING_QUEUE_NAME = 'processing';
export const PROCESSING_JOB_NAME = 'process-upload';

export type ProcessingJobPayload = {
  jobId: string;
  uploadId: string;
};

export class BullMqProcessingQueue implements ProcessingQueue {
  private queue: Queue<ProcessingJobPayload>;

  constructor(redisUrl: string) {
    const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });

    this.queue = new Queue<ProcessingJobPayload>(PROCESSING_QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        removeOnComplete: true,
        attempts: 1,
      },
    });
  }

  async enqueue(input: ProcessingJobPayload): Promise<void> {
    await this.queue.add(PROCESSING_JOB_NAME, input);
  }
}
