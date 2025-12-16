import 'dotenv/config';

import { Worker } from 'bullmq';
import IORedis from 'ioredis';

import { env } from './config/env';
import { prisma } from './db/prisma';
import {
  PROCESSING_JOB_NAME,
  PROCESSING_QUEUE_NAME,
  type ProcessingJobPayload,
} from './queues/bullmqProcessingQueue';

const main = async () => {
  if (!env.QUEUE_ENABLED) {
    // eslint-disable-next-line no-console
    console.log('QUEUE_ENABLED=false; worker exiting');
    return;
  }

  if (!env.REDIS_URL) {
    throw new Error('REDIS_URL is required to run the worker');
  }

  await prisma.$connect();

  const connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });

  // Placeholder processor: marks job as PROCESSING then COMPLETED.
  const worker = new Worker<ProcessingJobPayload>(
    PROCESSING_QUEUE_NAME,
    async (bullJob) => {
      if (bullJob.name !== PROCESSING_JOB_NAME) return;

      const { jobId } = bullJob.data;

      await prisma.processingJob.update({
        where: { id: jobId },
        data: { status: 'PROCESSING', startedAt: new Date() },
      });

      await prisma.processingJob.update({
        where: { id: jobId },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });
    },
    { connection },
  );

  worker.on('failed', (job, err) => {
    // eslint-disable-next-line no-console
    console.error('Worker job failed', job?.id, err);
  });

  // eslint-disable-next-line no-console
  console.log('Worker started');
};

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
