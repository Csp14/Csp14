export interface ProcessingQueue {
  enqueue(input: { jobId: string; uploadId: string }): Promise<void>;
}

export class NoopProcessingQueue implements ProcessingQueue {
  async enqueue(_input: { jobId: string; uploadId: string }): Promise<void> {
    return;
  }
}
