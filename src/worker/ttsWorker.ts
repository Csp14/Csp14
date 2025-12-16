import { Worker, Job } from 'bullmq';
import { QueueService } from '../services/queue';
import { ElevenLabsService } from '../services/elevenlabs';
import { prisma } from '../services/database';
import { logger, createJobLogger } from '../utils/logger';

export interface TTSJobData {
  transcriptionId: string;
  jobId: string;
  text: string;
  voiceId?: string;
  modelId?: string;
  stability?: number;
  similarityBoost?: number;
}

export class TTSWorker {
  private worker: Worker;

  constructor() {
    this.worker = new Worker(
      'tts',
      this.processJob.bind(this),
      {
        connection: QueueService.getConnection(),
        concurrency: 2, // Process up to 2 TTS jobs concurrently
      }
    );

    this.setupEventListeners();
  }

  private async processJob(job: Job<TTSJobData>) {
    const { transcriptionId, jobId, text, voiceId, modelId, stability, similarityBoost } = job.data;
    const logger = createJobLogger(jobId);
    
    const startTime = Date.now();

    try {
      logger.info('Starting TTS job', {
        transcriptionId,
        textLength: text.length,
        voiceId,
      });

      // Check if text is too long and needs chunking
      const chunks = ElevenLabsService.chunkText(text);
      const needsChunking = chunks.length > 1;

      logger.info('Text analysis', {
        jobId,
        textLength: text.length,
        chunks: chunks.length,
        needsChunking,
      });

      if (needsChunking) {
        // Process multiple chunks
        await this.processChunkedText(
          transcriptionId,
          jobId,
          chunks,
          { voiceId, modelId, stability, similarityBoost },
          logger
        );
      } else {
        // Process single chunk
        await this.processSingleText(
          transcriptionId,
          jobId,
          text,
          { voiceId, modelId, stability, similarityBoost },
          logger
        );
      }

      const processingTime = Date.now() - startTime;
      logger.info('TTS job completed', {
        transcriptionId,
        processingTime,
      });

      return {
        success: true,
        transcriptionId,
        jobId,
      };

    } catch (error) {
      const processingTime = Date.now() - startTime;
      logger.error('TTS job failed', {
        error,
        transcriptionId,
        processingTime,
        attempts: job.attemptsMade,
      });

      // Update audio asset with error status
      await this.updateAudioAssetError(
        transcriptionId,
        error instanceof Error ? error.message : 'Unknown error'
      );

      throw error;
    }
  }

  private async processSingleText(
    transcriptionId: string,
    jobId: string,
    text: string,
    options: any,
    logger: any
  ) {
    // Create audio asset record
    const audioAsset = await prisma.audioAsset.create({
      data: {
        transcriptionId,
        jobId,
        status: 'PROCESSING',
        voiceId: options.voiceId,
        modelId: options.modelId,
        stability: options.stability,
        similarityBoost: options.similarityBoost,
        totalChunks: 1,
        chunkIndex: 0,
      },
    });

    logger.info('Created audio asset record', { audioAssetId: audioAsset.id });

    // Generate speech
    const result = await ElevenLabsService.generateSpeech(text, jobId, options);

    // Update audio asset with results
    await prisma.audioAsset.update({
      where: { id: audioAsset.id },
      data: {
        status: 'COMPLETED',
        audioUrl: result.audioUrl,
        storageKey: result.audioPath,
        fileSize: result.fileSize,
        format: result.format,
        duration: result.duration,
        updatedAt: new Date(),
      },
    });

    logger.info('Audio asset updated with TTS results', {
      audioAssetId: audioAsset.id,
      audioUrl: result.audioUrl,
    });
  }

  private async processChunkedText(
    transcriptionId: string,
    jobId: string,
    chunks: string[],
    options: any,
    logger: any
  ) {
    logger.info('Processing chunked text', { totalChunks: chunks.length });

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const chunkJobId = `${jobId}_chunk${i}`;

      // Create audio asset record for this chunk
      const audioAsset = await prisma.audioAsset.create({
        data: {
          transcriptionId,
          jobId,
          status: 'PROCESSING',
          voiceId: options.voiceId,
          modelId: options.modelId,
          stability: options.stability,
          similarityBoost: options.similarityBoost,
          totalChunks: chunks.length,
          chunkIndex: i,
        },
      });

      logger.info('Created audio asset record for chunk', {
        audioAssetId: audioAsset.id,
        chunkIndex: i,
        totalChunks: chunks.length,
      });

      try {
        // Generate speech for this chunk
        const result = await ElevenLabsService.generateSpeech(chunk, chunkJobId, options);

        // Update audio asset with results
        await prisma.audioAsset.update({
          where: { id: audioAsset.id },
          data: {
            status: 'COMPLETED',
            audioUrl: result.audioUrl,
            storageKey: result.audioPath,
            fileSize: result.fileSize,
            format: result.format,
            duration: result.duration,
            updatedAt: new Date(),
          },
        });

        logger.info('Audio asset chunk completed', {
          audioAssetId: audioAsset.id,
          chunkIndex: i,
          audioUrl: result.audioUrl,
        });
      } catch (error) {
        // Update this chunk as failed, but continue with others
        await prisma.audioAsset.update({
          where: { id: audioAsset.id },
          data: {
            status: 'FAILED',
            errorMessage: error instanceof Error ? error.message : 'Unknown error',
            updatedAt: new Date(),
          },
        });

        logger.error('Audio asset chunk failed', {
          audioAssetId: audioAsset.id,
          chunkIndex: i,
          error,
        });
      }
    }
  }

  private async updateAudioAssetError(transcriptionId: string, errorMessage: string) {
    // Find all audio assets for this transcription that are still processing
    const audioAssets = await prisma.audioAsset.findMany({
      where: {
        transcriptionId,
        status: 'PROCESSING',
      },
    });

    // Update them all to failed
    await Promise.all(
      audioAssets.map((asset) =>
        prisma.audioAsset.update({
          where: { id: asset.id },
          data: {
            status: 'FAILED',
            errorMessage,
            updatedAt: new Date(),
          },
        })
      )
    );
  }

  private setupEventListeners() {
    this.worker.on('completed', (job, result) => {
      const logger = createJobLogger(job.data.jobId);
      logger.info('TTS job completed', { jobId: job.id, result });
    });

    this.worker.on('failed', (job, error) => {
      const logger = createJobLogger(job?.data?.jobId || 'unknown');
      logger.error('TTS job failed', {
        jobId: job?.id,
        error: error.message,
        attempts: job?.attemptsMade,
      });
    });

    this.worker.on('stalled', (jobId) => {
      logger.warn('TTS job stalled', { jobId });
    });

    this.worker.on('progress', (job, progress) => {
      const logger = createJobLogger(job.data.jobId);
      logger.info('TTS job progress', { jobId: job.id, progress });
    });
  }

  public async shutdown() {
    try {
      await this.worker.close();
      logger.info('TTS worker shutdown complete');
    } catch (error) {
      logger.error('Error during TTS worker shutdown', { error });
      throw error;
    }
  }
}

export default TTSWorker;
