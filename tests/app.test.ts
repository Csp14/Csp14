import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app';
import { NoopProcessingQueue } from '../src/queues/processingQueue';
import { InMemoryJobsRepository } from '../src/repositories/jobsRepository';
import { InMemoryUploadsRepository } from '../src/repositories/uploadsRepository';

describe('backend scaffold', () => {
  it('validates upload initiation payload', async () => {
    const app = createApp({
      uploadsRepo: new InMemoryUploadsRepository(),
      jobsRepo: new InMemoryJobsRepository(),
      queue: new NoopProcessingQueue(),
    });

    const res = await request(app)
      .post('/api/v1/uploads/initiate')
      .send({ contentType: 'video/mp4' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('creates and persists a job (in-memory) and retrieves status', async () => {
    const app = createApp({
      uploadsRepo: new InMemoryUploadsRepository(),
      jobsRepo: new InMemoryJobsRepository(),
      queue: new NoopProcessingQueue(),
    });

    const createRes = await request(app)
      .post('/api/v1/uploads/initiate')
      .send({ filename: 'video.mp4', contentType: 'video/mp4' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.job.id).toBeDefined();

    const jobId = createRes.body.job.id as string;

    const getRes = await request(app).get(`/api/v1/jobs/${jobId}`);

    expect(getRes.status).toBe(200);
    expect(getRes.body.job.id).toBe(jobId);
    expect(getRes.body.job.status).toBe('QUEUED');
  });
});
