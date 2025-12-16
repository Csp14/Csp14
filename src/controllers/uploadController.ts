import { Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../services/database';
import { QueueService } from '../services/queue';
import { APIResponse } from '../types';
import { logger, createUploadLogger } from '../utils/logger';

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      'video/mp4',
      'video/avi',
      'video/mov',
      'video/wmv',
      'video/flv',
      'video/webm',
      'audio/mp3',
      'audio/wav',
      'audio/m4a',
      'audio/aac',
    ];
    
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type'));
    }
  },
});

export const uploadFile = upload.single('file');

export const handleFileUpload = async (req: Request, res: Response) => {
  const jobId = uuidv4();
  const logger = createUploadLogger(jobId);

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded',
      } as APIResponse);
    }

    const { originalname, mimetype, size, buffer } = req.file;
    
    logger.info('Processing file upload', {
      filename: originalname,
      mimeType: mimetype,
      fileSize: size,
      jobId,
    });

    // Create uploads directory if it doesn't exist
    const uploadDir = path.join(process.cwd(), 'uploads');
    await fs.mkdir(uploadDir, { recursive: true });

    // Save file to disk
    const filePath = path.join(uploadDir, `${jobId}-${originalname}`);
    await fs.writeFile(filePath, buffer);

    // Create job record in database
    const job = await prisma.job.create({
      data: {
        id: jobId,
        filename: originalname,
        originalPath: filePath,
        fileSize: size,
        mimeType: mimetype,
        status: 'PENDING',
      },
    });

    logger.info('Job created in database', { jobId });

    // Add transcription job to queue
    await QueueService.addTranscriptionJob({
      jobId,
      filename: originalname,
      filePath,
      mimeType: mimetype,
      fileSize: size,
    });

    logger.info('Transcription job queued', { jobId });

    const response: APIResponse = {
      success: true,
      data: {
        jobId: job.id,
        filename: job.filename,
        status: job.status,
        fileSize: job.fileSize,
        createdAt: job.createdAt,
      },
      message: 'File uploaded successfully and queued for transcription',
    };

    res.status(201).json(response);
  } catch (error) {
    logger.error('File upload failed', { error });

    // Clean up file if job creation fails
    try {
      if (req.file) {
        const filePath = path.join(process.cwd(), 'uploads', `${jobId}-${req.file.originalname}`);
        await fs.unlink(filePath);
      }
    } catch (cleanupError) {
      logger.error('Failed to cleanup uploaded file', { cleanupError });
    }

    const response: APIResponse = {
      success: false,
      error: 'File upload failed',
      message: error instanceof Error ? error.message : 'Unknown error',
    };

    res.status(500).json(response);
  }
};

export const getJobStatus = async (req: Request, res: Response) => {
  const { jobId } = req.params;
  const logger = createUploadLogger(jobId);

  try {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        mediaAsset: true,
        transcriptions: {
          include: {
            captionSegments: true,
          },
        },
      },
    });

    if (!job) {
      return res.status(404).json({
        success: false,
        error: 'Job not found',
      } as APIResponse);
    }

    const response: APIResponse = {
      success: true,
      data: {
        jobId: job.id,
        filename: job.filename,
        status: job.status,
        errorMessage: job.errorMessage,
        muxAssetId: job.muxAssetId,
        muxPlaybackId: job.muxPlaybackId,
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
        completedAt: job.completedAt,
        mediaAsset: job.mediaAsset,
        transcriptions: job.transcriptions.map(t => ({
          id: t.id,
          provider: t.provider,
          status: t.status,
          captionText: t.captionText,
          confidence: t.confidence,
          language: t.language,
          duration: t.duration,
          wordsCount: t.wordsCount,
          cost: t.cost,
          processingTime: t.processingTime,
          captionSegments: t.captionSegments,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
        })),
      },
    };

    res.json(response);
  } catch (error) {
    logger.error('Failed to get job status', { error });

    const response: APIResponse = {
      success: false,
      error: 'Failed to retrieve job status',
      message: error instanceof Error ? error.message : 'Unknown error',
    };

    res.status(500).json(response);
  }
};

export const getAllJobs = async (req: Request, res: Response) => {
  const logger = createUploadLogger('all');

  try {
    const { status, limit = '20', offset = '0' } = req.query;

    const jobs = await prisma.job.findMany({
      where: status ? { status: status as any } : undefined,
      take: parseInt(limit as string),
      skip: parseInt(offset as string),
      orderBy: { createdAt: 'desc' },
      include: {
        mediaAsset: true,
        transcriptions: true,
      },
    });

    const total = await prisma.job.count({
      where: status ? { status: status as any } : undefined,
    });

    const response: APIResponse = {
      success: true,
      data: {
        jobs: jobs.map(job => ({
          id: job.id,
          filename: job.filename,
          status: job.status,
          fileSize: job.fileSize,
          mimeType: job.mimeType,
          muxAssetId: job.muxAssetId,
          muxPlaybackId: job.muxPlaybackId,
          createdAt: job.createdAt,
          updatedAt: job.updatedAt,
          completedAt: job.completedAt,
          transcriptionsCount: job.transcriptions.length,
        })),
        pagination: {
          total,
          limit: parseInt(limit as string),
          offset: parseInt(offset as string),
          hasMore: parseInt(offset as string) + parseInt(limit as string) < total,
        },
      },
    };

    res.json(response);
  } catch (error) {
    logger.error('Failed to get all jobs', { error });

    const response: APIResponse = {
      success: false,
      error: 'Failed to retrieve jobs',
      message: error instanceof Error ? error.message : 'Unknown error',
    };

    res.status(500).json(response);
  }
};
