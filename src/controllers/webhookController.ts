import { Request, Response } from 'express';
import { prisma } from '../services/database';
import { MuxService } from '../services/mux';
import { DeepgramService } from '../services/deepgram';
import { AssemblyAIService } from '../services/assemblyai';
import { QueueService } from '../services/queue';
import { APIResponse } from '../types';
import { logger, createWebhookLogger } from '../utils/logger';

export const handleMuxWebhook = async (req: Request, res: Response) => {
  const logger = createWebhookLogger('MUX');
  
  try {
    const { type, data } = req.body;
    
    logger.info('Received Mux webhook', { type, data });

    if (type === 'video.asset.ready') {
      const { id: assetId, playback_ids } = data;
      
      // Find job by asset ID
      const job = await prisma.job.findFirst({
        where: { muxAssetId: assetId },
      });

      if (job) {
        logger.info('Processing Mux asset ready event', { jobId: job.id, assetId });

        // Update job status
        await prisma.job.update({
          where: { id: job.id },
          data: {
            status: 'UPLOADED',
            muxPlaybackId: playback_ids?.[0]?.id,
            updatedAt: new Date(),
          },
        });

        // Update or create media asset record
        await prisma.mediaAsset.upsert({
          where: { jobId: job.id },
          update: {
            muxAssetId: assetId,
            muxPlaybackId: playback_ids?.[0]?.id,
            status: 'ready',
            updatedAt: new Date(),
          },
          create: {
            jobId: job.id,
            muxAssetId: assetId,
            muxPlaybackId: playback_ids?.[0]?.id,
            status: 'ready',
          },
        });

        logger.info('Job status updated after Mux asset ready', { jobId: job.id });
      }
    }

    res.status(200).json({ success: true });
  } catch (error) {
    logger.error('Failed to process Mux webhook', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to process webhook',
    });
  }
};

export const handleDeepgramWebhook = async (req: Request, res: Response) => {
  const logger = createWebhookLogger('DEEPGRAM');
  
  try {
    const webhookData = req.body;
    const { transcriptionId, status, isCompleted } = DeepgramService.handleWebhook(webhookData);
    
    logger.info('Received Deepgram webhook', { transcriptionId, status });

    // Find transcription by ID
    const transcription = await prisma.transcription.findUnique({
      where: { id: transcriptionId },
      include: { job: true },
    });

    if (transcription) {
      if (isCompleted) {
        // Get the actual results
        const result = await DeepgramService.getTranscription(transcriptionId, transcription.jobId);
        
        // Update transcription record
        await prisma.transcription.update({
          where: { id: transcriptionId },
          data: {
            status: 'completed',
            captionText: result.captionText,
            confidence: result.confidence,
            duration: result.duration,
            wordsCount: result.wordsCount,
            webhookData: webhookData,
            updatedAt: new Date(),
          },
        });

        // Create caption segments
        if (result.segments) {
          await prisma.captionSegment.createMany({
            data: result.segments.map(segment => ({
              transcriptionId,
              startTime: segment.startTime,
              endTime: segment.endTime,
              text: segment.text,
              confidence: segment.confidence,
              words: segment.words as any,
            })),
          });
        }

        // Update job status
        await prisma.job.update({
          where: { id: transcription.jobId },
          data: {
            status: 'COMPLETED',
            completedAt: new Date(),
            updatedAt: new Date(),
          },
        });

        logger.info('Deepgram transcription completed', { 
          transcriptionId, 
          jobId: transcription.jobId 
        });

        // Trigger TTS job if caption text is available
        if (result.captionText) {
          try {
            await QueueService.addTTSJob({
              transcriptionId,
              jobId: transcription.jobId,
              text: result.captionText,
            });
            logger.info('TTS job enqueued for transcription', { 
              transcriptionId, 
              jobId: transcription.jobId 
            });
          } catch (error) {
            logger.error('Failed to enqueue TTS job', { 
              transcriptionId, 
              error 
            });
          }
        }
      } else {
        // Update status
        await prisma.transcription.update({
          where: { id: transcriptionId },
          data: {
            status,
            webhookData: webhookData,
            updatedAt: new Date(),
          },
        });
      }
    }

    res.status(200).json({ success: true });
  } catch (error) {
    logger.error('Failed to process Deepgram webhook', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to process webhook',
    });
  }
};

export const handleAssemblyAIWebhook = async (req: Request, res: Response) => {
  const logger = createWebhookLogger('ASSEMBLYAI');
  
  try {
    const webhookData = req.body;
    const { transcriptionId, status, isCompleted } = AssemblyAIService.handleWebhook(webhookData);
    
    logger.info('Received AssemblyAI webhook', { transcriptionId, status });

    // Find transcription by ID
    const transcription = await prisma.transcription.findUnique({
      where: { id: transcriptionId },
      include: { job: true },
    });

    if (transcription) {
      if (isCompleted) {
        // Get the actual results
        const result = await AssemblyAIService.getTranscription(transcriptionId, transcription.jobId);
        
        // Update transcription record
        await prisma.transcription.update({
          where: { id: transcriptionId },
          data: {
            status: 'completed',
            captionText: result.captionText,
            confidence: result.confidence,
            duration: result.duration,
            wordsCount: result.wordsCount,
            webhookData: webhookData,
            updatedAt: new Date(),
          },
        });

        // Create caption segments
        if (result.segments) {
          await prisma.captionSegment.createMany({
            data: result.segments.map(segment => ({
              transcriptionId,
              startTime: segment.startTime,
              endTime: segment.endTime,
              text: segment.text,
              confidence: segment.confidence,
              words: segment.words as any,
            })),
          });
        }

        // Update job status
        await prisma.job.update({
          where: { id: transcription.jobId },
          data: {
            status: 'COMPLETED',
            completedAt: new Date(),
            updatedAt: new Date(),
          },
        });

        logger.info('AssemblyAI transcription completed', { 
          transcriptionId, 
          jobId: transcription.jobId 
        });

        // Trigger TTS job if caption text is available
        if (result.captionText) {
          try {
            await QueueService.addTTSJob({
              transcriptionId,
              jobId: transcription.jobId,
              text: result.captionText,
            });
            logger.info('TTS job enqueued for transcription', { 
              transcriptionId, 
              jobId: transcription.jobId 
            });
          } catch (error) {
            logger.error('Failed to enqueue TTS job', { 
              transcriptionId, 
              error 
            });
          }
        }
      } else {
        // Update status
        await prisma.transcription.update({
          where: { id: transcriptionId },
          data: {
            status,
            webhookData: webhookData,
            updatedAt: new Date(),
          },
        });
      }
    }

    res.status(200).json({ success: true });
  } catch (error) {
    logger.error('Failed to process AssemblyAI webhook', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to process webhook',
    });
  }
};
