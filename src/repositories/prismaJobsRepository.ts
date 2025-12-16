import type { PrismaClient } from '@prisma/client';

import type { JobStatus } from '../domain/models';
import type { JobUpdate, JobsRepository } from './jobsRepository';

export class PrismaJobsRepository implements JobsRepository {
  constructor(private prisma: PrismaClient) {}

  async createForUpload(input: {
    uploadId: string;
    inputUri?: string | null;
  }) {
    return this.prisma.processingJob.create({
      data: {
        uploadId: input.uploadId,
        inputUri: input.inputUri ?? null,
      },
    });
  }

  async findById(id: string) {
    return this.prisma.processingJob.findUnique({ where: { id } });
  }

  async update(id: string, patch: JobUpdate) {
    return this.prisma.processingJob.update({
      where: { id },
      data: {
        status: patch.status,
        inputUri: patch.inputUri,
        outputUri: patch.outputUri,
        errorMessage: patch.errorMessage,
        startedAt: patch.startedAt,
        completedAt: patch.completedAt,
      },
    });
  }

  async setStatus(id: string, status: JobStatus) {
    return this.prisma.processingJob.update({ where: { id }, data: { status } });
  }
}
