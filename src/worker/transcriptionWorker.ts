import { Worker } from 'bullmq';
import { QueueService } from '../services/queue';
import { MuxService } from '../services/mux';
import { DeepgramService } from '../services/deepgram';
import { AssemblyAIService } from '../services/assemblyai';
import { prisma } from '../services/database';
import { JobData } from '../types';
import { logger, createJobLogger } from '../utils/logger';

export class TranscriptionWorker {
  private worker: Worker;

  constructor() {
    this.worker = new Worker(
      'transcription',
      this.processJob.bind(this),
      {
        connection: QueueService.getConnection(),
        concurrency: 3, // Process up to 3 jobs concurrently
      }
    );

    this.setupEventListeners();
  }

  private async processJob(job: any) {
    const { jobId, filename, filePath, mimeType, fileSize }: JobData = job.data;
    const logger = createJobLogger(jobId);
    
    let startTime = Date.now();

    try {
      logger.info('Starting transcription job', { filename, mimeType, fileSize });

      // Step 1: Update job status to UPLOADING
      await this.updateJobStatus(jobId, 'UPLOADING', null);

      // Step 2: Upload to Mux
      const muxData = await this.uploadToMux(filePath, filename, jobId, logger);
      
      // Step 3: Create transcription records for both providers
      const transcriptions = await this.createTranscriptionRecords(jobId);
      
      // Step 4: Submit to both providers
      await this.submitToTranscriptionProviders(
        muxData,
        transcriptions,
        jobId,
        logger
      );

      const processingTime = Date.now() - startTime;
      logger.info('Transcription job processing completed', { 
        processingTime,
        muxAssetId: muxData.assetId,
        transcriptionIds: transcriptions.map(t => t.id),
      });

      return {
        success: true,
        jobId,
        muxAssetId: muxData.assetId,
        transcriptionIds: transcriptions.map(t => t.id),
      };

    } catch (error) {
      const processingTime = Date.now() - startTime;
      logger.error('Transcription job failed', { 
        error,
        processingTime,
        attempts: job.attemptsMade,
      });

      // Update job with error status
      await this.updateJobStatus(
        jobId,
        'FAILED',
        error instanceof Error ? error.message : 'Unknown error'
      );

      throw error;
    }
  }

  private async updateJobStatus(jobId: string, status: string, errorMessage: string | null) {
    const updateData: any = {
      status,
      updatedAt: new Date(),
    };

    if (status === 'COMPLETED') {
      updateData.completedAt = new Date();
    }

    if (errorMessage) {
      updateData.errorMessage = errorMessage;
    }

    await prisma.job.update({
      where: { id: jobId },
      data: updateData,
    });
  }

  private async uploadToMux(filePath: string, filename: string, jobId: string, logger: any) {
    try {
      // Read file buffer
      const fs = await import('fs');
      const fileBuffer = fs.readFileSync(filePath);

      // Upload to Mux
      const muxData = await MuxService.uploadVideo(fileBuffer, filename, jobId);
      
      // Update job with Mux asset info
      await prisma.job.update({
        where: { id: jobId },
        data: {
          muxAssetId: muxData.assetId,
          muxPlaybackId: muxData.playbackId,
        },
      });

      // Create or update media asset record
      await prisma.mediaAsset.upsert({
        where: { jobId },
        update: {
          muxAssetId: muxData.assetId,
          muxPlaybackId: muxData.playbackId,
          duration: muxData.duration,
          width: muxData.width,
          height: muxData.height,
          aspectRatio: muxData.aspectRatio,
          frameRate: muxData.frameRate,
          status: muxData.status,
          updatedAt: new Date(),
        },
        create: {
          jobId,
          muxAssetId: muxData.assetId,
          muxPlaybackId: muxData.playbackId,
          duration: muxData.duration,
          width: muxData.width,
          height: muxData.height,
          aspectRatio: muxData.aspectRatio,
          frameRate: muxData.frameRate,
          status: muxData.status,
        },
      });

      logger.info('Mux upload completed', { 
        assetId: muxData.assetId, 
        playbackId: muxData.playbackId 
      });

      return muxData;
    } catch (error) {
      logger.error('Mux upload failed', { error });
      throw new Error(`Mux upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async createTranscriptionRecords(jobId: string) {
    // Create transcription records for both providers
    const transcriptions = await Promise.all([
      prisma.transcription.create({
        data: {
          jobId,
          provider: 'DEEPGRAM',
          status: 'pending',
        },
      }),
      prisma.transcription.create({
        data: {
          jobId,
          provider: 'ASSEMBLYAI',
          status: 'pending',
        },
      }),
    ]);

    return transcriptions;
  }

  private async submitToTranscriptionProviders(
    muxData: any,
    transcriptions: any[],
    jobId: string,
    logger: any
  ) {
    // Construct audio URL from Mux playback ID
    const audioUrl = muxData.playbackId 
      ? `https://stream.mux.com/${muxData.playbackId}.m3u8`
      : `https://stream.mux.com/${muxData.assetId}.m3u8`;

    // Webhook URLs (in production, these would be your actual webhook endpoints)
    const webhookBaseUrl = process.env.WEBHOOK_BASE_URL || 'http://localhost:3000';
    const deepgramWebhookUrl = `${webhookBaseUrl}/webhooks/deepgram`;
    const assemblyaiWebhookUrl = `${webhookBaseUrl}/webhooks/assemblyai`;

    // Submit to Deepgram
    try {
      logger.info('Submitting to Deepgram', { audioUrl });
      
      const deepgramId = await DeepgramService.submitTranscription(
        audioUrl,
        jobId,
        deepgramWebhookUrl
      );

      await prisma.transcription.update({
        where: { id: transcriptions[0].id },
        data: {
          id: deepgramId, // Update the ID to match the provider's ID
          status: 'processing',
        },
      });

      logger.info('Deepgram submission completed', { deepgramId });
    } catch (error) {
      logger.error('Deepgram submission failed', { error });
      
      await prisma.transcription.update({
        where: { id: transcriptions[0].id },
        data: {
          status: 'failed',
          errorMessage: error instanceof Error ? error.message : 'Unknown error',
        },
      });
    }

    // Submit to AssemblyAI
    try {
      logger.info('Submitting to AssemblyAI', { audioUrl });
      
      const assemblyaiId = await AssemblyAIService.submitTranscription(
        audioUrl,
        jobId,
        assemblyaiWebhookUrl
      );

      await prisma.transcription.update({
        where: { id: transcriptions[1].id },
        data: {
          id: assemblyaiId, // Update the ID to match the provider's ID
          status: 'processing',
        },
      });

      logger.info('AssemblyAI submission completed', { assemblyaiId });
    } catch (error) {
      logger.error('AssemblyAI submission failed', { error });
      
      await prisma.transcription.update({
        where: { id: transcriptions[1].id },
        data: {
          status: 'failed',
          errorMessage: error instanceof Error ? error.message : 'Unknown error',
        },
      });
    }
  }

  private setupEventListeners() {
    this.worker.on('completed', (job, result) => {
      const logger = createJobLogger(job.data.jobId);
      logger.info('Job completed', { jobId: job.id, result });
    });

    this.worker.on('failed', (job, error) => {
      const logger = createJobLogger(job?.data?.jobId || 'unknown');
      logger.error('Job failed', { 
        jobId: job?.id, 
        error: error.message,
        attempts: job?.attemptsMade,
      });
    });

    this.worker.on('stalled', (jobId) => {
      logger.warn('Job stalled', { jobId });
    });

    this.worker.on('progress', (job, progress) => {
      const logger = createJobLogger(job.data.jobId);
      logger.info('Job progress', { jobId: job.id, progress });
    });
  }

  public async shutdown() {
    try {
      await this.worker.close();
      logger.info('Transcription worker shutdown complete');
    } catch (error) {
      logger.error('Error during worker shutdown', { error });
      throw error;
    }
  }
}

export default TranscriptionWorker;
