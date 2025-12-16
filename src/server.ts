import 'dotenv/config';

import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './db/prisma';
import { BullMqProcessingQueue } from './queues/bullmqProcessingQueue';
import { NoopProcessingQueue } from './queues/processingQueue';
import { PrismaJobsRepository } from './repositories/prismaJobsRepository';
import { PrismaUploadsRepository } from './repositories/prismaUploadsRepository';

const main = async () => {
  await prisma.$connect();

  const uploadsRepo = new PrismaUploadsRepository(prisma);
  const jobsRepo = new PrismaJobsRepository(prisma);

  const queue =
    env.QUEUE_ENABLED && env.REDIS_URL
      ? new BullMqProcessingQueue(env.REDIS_URL)
      : new NoopProcessingQueue();

  const app = createApp({ uploadsRepo, jobsRepo, queue });

  app.listen(env.PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`API listening on :${env.PORT}`);
  });
};

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
