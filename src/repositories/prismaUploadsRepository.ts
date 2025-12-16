import type { PrismaClient } from '@prisma/client';

import type { UploadsRepository } from './uploadsRepository';

export class PrismaUploadsRepository implements UploadsRepository {
  constructor(private prisma: PrismaClient) {}

  async createInitiated(input: {
    userId?: string | null;
    originalFilename: string;
    contentType: string;
  }) {
    return this.prisma.upload.create({
      data: {
        userId: input.userId ?? null,
        originalFilename: input.originalFilename,
        contentType: input.contentType,
        status: 'INITIATED',
      },
    });
  }

  async findById(id: string) {
    return this.prisma.upload.findUnique({ where: { id } });
  }
}
