import { randomUUID } from 'node:crypto';

import type { JobStatus, ProcessingJob } from '../domain/models';

export type JobUpdate = Partial<
  Pick<
    ProcessingJob,
    'status' | 'inputUri' | 'outputUri' | 'errorMessage' | 'startedAt' | 'completedAt'
  >
>;

export interface JobsRepository {
  createForUpload(input: {
    uploadId: string;
    inputUri?: string | null;
  }): Promise<ProcessingJob>;
  findById(id: string): Promise<ProcessingJob | null>;
  update(id: string, patch: JobUpdate): Promise<ProcessingJob>;
  setStatus(id: string, status: JobStatus): Promise<ProcessingJob>;
}

export class InMemoryJobsRepository implements JobsRepository {
  private jobs = new Map<string, ProcessingJob>();

  async createForUpload(input: {
    uploadId: string;
    inputUri?: string | null;
  }): Promise<ProcessingJob> {
    const now = new Date();

    const job: ProcessingJob = {
      id: randomUUID(),
      uploadId: input.uploadId,
      status: 'QUEUED',
      inputUri: input.inputUri ?? null,
      outputUri: null,
      errorMessage: null,
      startedAt: null,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    this.jobs.set(job.id, job);
    return job;
  }

  async findById(id: string): Promise<ProcessingJob | null> {
    return this.jobs.get(id) ?? null;
  }

  async update(id: string, patch: JobUpdate): Promise<ProcessingJob> {
    const existing = this.jobs.get(id);
    if (!existing) throw new Error(`Job not found: ${id}`);

    const updated: ProcessingJob = {
      ...existing,
      ...patch,
      updatedAt: new Date(),
    };

    this.jobs.set(id, updated);
    return updated;
  }

  async setStatus(id: string, status: JobStatus): Promise<ProcessingJob> {
    return this.update(id, { status });
  }
}
