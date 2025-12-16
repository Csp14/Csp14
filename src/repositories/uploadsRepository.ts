import { randomUUID } from 'node:crypto';

import type { Upload } from '../domain/models';

export interface UploadsRepository {
  createInitiated(input: {
    userId?: string | null;
    originalFilename: string;
    contentType: string;
  }): Promise<Upload>;
  findById(id: string): Promise<Upload | null>;
}

export class InMemoryUploadsRepository implements UploadsRepository {
  private uploads = new Map<string, Upload>();

  async createInitiated(input: {
    userId?: string | null;
    originalFilename: string;
    contentType: string;
  }): Promise<Upload> {
    const now = new Date();

    const upload: Upload = {
      id: randomUUID(),
      userId: input.userId ?? null,
      status: 'INITIATED',
      originalFilename: input.originalFilename,
      contentType: input.contentType,
      sourceUri: null,
      createdAt: now,
      updatedAt: now,
    };

    this.uploads.set(upload.id, upload);
    return upload;
  }

  async findById(id: string): Promise<Upload | null> {
    return this.uploads.get(id) ?? null;
  }
}
