export type UploadStatus = 'INITIATED' | 'UPLOADED';

export type JobStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface Upload {
  id: string;
  userId: string | null;
  status: UploadStatus;
  originalFilename: string;
  contentType: string;
  sourceUri: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProcessingJob {
  id: string;
  uploadId: string;
  status: JobStatus;
  inputUri: string | null;
  outputUri: string | null;
  errorMessage: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
