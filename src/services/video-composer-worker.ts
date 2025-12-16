import { Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { AssetDownloader } from './asset-downloader';
import { VideoComposer } from './video-composer';
import { S3Uploader } from './s3-uploader';
import { VideoCompositionJob, ProcessingResult } from '../types';
import pino from 'pino';

const logger = pino({ name: 'video-composer-worker' });

export class VideoComposerWorker {
  private worker: Worker;
  private prisma: PrismaClient;
  private assetDownloader: AssetDownloader;
  private videoComposer: VideoComposer;
  private s3Uploader: S3Uploader;

  constructor() {
    this.prisma = new PrismaClient();
    this.assetDownloader = new AssetDownloader();
    this.videoComposer = new VideoComposer();
    this.s3Uploader = new S3Uploader();

    this.worker = new Worker('video-composition', this.processJob.bind(this), {
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
      },
      concurrency: 2, // Process 2 jobs concurrently
    });

    this.setupEventHandlers();
  }

  async initialize(): Promise<void> {
    await this.prisma.$connect();
    await this.assetDownloader.initialize();
    await this.videoComposer.initialize();
    await this.s3Uploader.initialize();
    
    logger.info('Video composer worker initialized successfully');
  }

  async shutdown(): Promise<void> {
    await this.worker.close();
    await this.prisma.$disconnect();
  }

  private async processJob(job: Job): Promise<void> {
    const { jobId } = job.data as { jobId: string };
    
    logger.info(`Starting video composition job ${jobId}`);

    try {
      // Update job status to processing
      await this.updateJobStatus(jobId, 'PROCESSING');

      // Get job details from database
      const jobRecord = await this.prisma.videoCompositionJob.findUnique({
        where: { id: jobId },
      });

      if (!jobRecord) {
        throw new Error(`Job ${jobId} not found in database`);
      }

      const jobData: VideoCompositionJob = {
        id: jobRecord.id,
        originalVideoUrl: jobRecord.originalVideoUrl,
        captionData: jobRecord.captionData as any[],
        voiceoverUrl: jobRecord.voiceoverUrl || undefined,
        originalAudioUrl: jobRecord.originalAudioUrl || undefined,
        outputFormat: jobRecord.outputFormat as 'mp4',
        status: jobRecord.status as any,
        downloadableUrl: jobRecord.downloadableUrl || undefined,
        error: jobRecord.error || undefined,
        metadata: jobRecord.metadata as any,
        createdAt: jobRecord.createdAt,
        updatedAt: jobRecord.updatedAt,
      };

      // Download source assets
      const videoAsset = await this.assetDownloader.downloadAsset(jobData.originalVideoUrl, 'video');
      let voiceoverAsset = null;
      let originalAudioAsset = null;

      if (jobData.voiceoverUrl) {
        voiceoverAsset = await this.assetDownloader.downloadAsset(jobData.voiceoverUrl, 'audio');
      }

      if (jobData.originalAudioUrl) {
        originalAudioAsset = await this.assetDownloader.downloadAsset(jobData.originalAudioUrl, 'audio');
      }

      // Process video with FFmpeg
      const processingResult = await this.videoComposer.composeVideo(
        videoAsset.localPath,
        jobData.captionData,
        voiceoverAsset?.localPath,
        originalAudioAsset?.localPath
      );

      if (!processingResult.success) {
        throw new Error(`Video processing failed: ${processingResult.error}`);
      }

      // Upload the processed video to S3
      const uploadResult = await this.s3Uploader.uploadFile(
        processingResult.outputPath!,
        `videos/composed-${jobId}.mp4`,
        'video/mp4'
      );

      // Update job with downloadable URL
      await this.prisma.videoCompositionJob.update({
        where: { id: jobId },
        data: {
          status: 'COMPLETED',
          downloadableUrl: uploadResult.url,
          metadata: {
            fileSize: processingResult.fileSize,
            duration: processingResult.duration,
            processedAt: new Date().toISOString(),
          },
        },
      });

      logger.info(`Job ${jobId} completed successfully`);

      // Clean up temporary files
      await this.cleanupAssets(videoAsset, voiceoverAsset, originalAudioAsset);
      await this.videoComposer.cleanupTempFiles(processingResult.outputPath!);

    } catch (error) {
      logger.error(`Job ${jobId} failed: ${error instanceof Error ? error.message : 'Unknown error'}`, { error });

      // Update job status to failed
      await this.updateJobStatus(jobId, 'FAILED', error instanceof Error ? error.message : 'Unknown error');

      // Clean up any downloaded assets
      await this.cleanupAssets(
        { localPath: '', originalUrl: '', filename: '' },
        null,
        null
      );
    }
  }

  private async updateJobStatus(
    jobId: string, 
    status: 'PROCESSING' | 'COMPLETED' | 'FAILED',
    error?: string
  ): Promise<void> {
    await this.prisma.videoCompositionJob.update({
      where: { id: jobId },
      data: {
        status,
        ...(error && { error }),
      },
    });
  }

  private async cleanupAssets(
    videoAsset: any,
    voiceoverAsset: any,
    originalAudioAsset: any
  ): Promise<void> {
    const assets = [videoAsset];
    if (voiceoverAsset) assets.push(voiceoverAsset);
    if (originalAudioAsset) assets.push(originalAudioAsset);

    for (const asset of assets) {
      if (asset && asset.localPath) {
        await this.assetDownloader.cleanupAsset(asset);
      }
    }
  }

  private setupEventHandlers(): void {
    this.worker.on('completed', (job) => {
      logger.info(`Job ${job.id} completed`);
    });

    this.worker.on('failed', (job, err) => {
      logger.error(`Job ${job?.id} failed: ${err.message}`, { error: err });
    });

    this.worker.on('error', (err) => {
      logger.error('Worker error:', { error: err });
    });
  }
}
