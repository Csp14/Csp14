import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';

import type { ProcessingQueue } from './queues/processingQueue';
import type { JobsRepository } from './repositories/jobsRepository';
import type { UploadsRepository } from './repositories/uploadsRepository';
import { errorHandler } from './middleware/errorHandler';
import { openapiSpec } from './openapi/spec';
import { createJobsRouter } from './routes/jobs';
import { createUploadsRouter } from './routes/uploads';
import { createHooksRouter } from './routes/hooks';

export type AppDeps = {
  uploadsRepo: UploadsRepository;
  jobsRepo: JobsRepository;
  queue: ProcessingQueue;
};

export const createApp = (deps: AppDeps) => {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(morgan('dev'));

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/openapi.json', (_req, res) => {
    res.json(openapiSpec);
  });

  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

  app.use('/api/v1/uploads', createUploadsRouter(deps));
  app.use('/api/v1/jobs', createJobsRouter({ jobsRepo: deps.jobsRepo }));
  app.use('/api/v1/hooks', createHooksRouter({ jobsRepo: deps.jobsRepo }));

  app.use(errorHandler);

  return app;
};
