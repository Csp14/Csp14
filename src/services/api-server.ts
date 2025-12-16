import express, { Request, Response } from 'express';
import { PrismaClient, JobStatus } from '@prisma/client';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { S3Uploader } from './s3-uploader';
import { QueueService } from './queue-service';
import pino from 'pino';

const logger = pino({ name: 'api-server' });

export class ApiServer {
  private app: express.Application;
  private prisma: PrismaClient;
  private s3Uploader: S3Uploader;
  private queueService: QueueService;

  constructor() {
    this.app = express();
    this.prisma = new PrismaClient();
    this.s3Uploader = new S3Uploader();
    this.queueService = new QueueService();
    
    this.setupMiddleware();
    this.setupRoutes();
  }

  private setupMiddleware(): void {
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true }));
    
    // CORS for web app
    this.app.use((req, res, next) => {
      res.header('Access-Control-Allow-Origin', process.env.WEB_APP_URL || '*');
      res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      
      if (req.method === 'OPTIONS') {
        res.sendStatus(200);
      } else {
        next();
      }
    });
  }

  private setupRoutes(): void {
    // Health check
    this.app.get('/health', (req: Request, res: Response) => {
      res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });

    // Create video composition job
    this.app.post('/api/v1/composition-jobs', async (req: Request, res: Response) => {
      try {
        const jobSchema = z.object({
          originalVideoUrl: z.string().url(),
          captionData: z.array(z.object({
            startTime: z.number().min(0),
            endTime: z.number().min(0),
            text: z.string().min(1),
            position: z.object({
              x: z.number().min(0).max(1),
              y: z.number().min(0).max(1),
              fontSize: z.number().optional(),
              fontFamily: z.string().optional(),
              color: z.string().optional(),
              backgroundColor: z.string().optional(),
              strokeColor: z.string().optional(),
              strokeWidth: z.number().optional(),
            }).optional(),
          })),
          voiceoverUrl: z.string().url().optional(),
          originalAudioUrl: z.string().url().optional(),
          outputFormat: z.enum(['mp4']).default('mp4'),
        });

        const jobData = jobSchema.parse(req.body);

        // Create job in database
        const job = await this.prisma.videoCompositionJob.create({
          data: {
            id: uuidv4(),
            originalVideoUrl: jobData.originalVideoUrl,
            captionData: jobData.captionData,
            voiceoverUrl: jobData.voiceoverUrl,
            originalAudioUrl: jobData.originalAudioUrl,
            outputFormat: jobData.outputFormat,
            status: 'PENDING',
          },
        });

        // Add to processing queue
        await this.queueService.addJob(job.id);
        logger.info(`Job ${job.id} created and queued for processing`);

        res.status(201).json({
          id: job.id,
          status: job.status,
          createdAt: job.createdAt,
          message: 'Job created successfully',
        });
      } catch (error) {
        logger.error('Failed to create composition job', { error });
        res.status(400).json({
          error: 'Invalid job data',
          details: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    });

    // Get job status
    this.app.get('/api/v1/composition-jobs/:id', async (req: Request, res: Response) => {
      try {
        const { id } = req.params;

        const job = await this.prisma.videoCompositionJob.findUnique({
          where: { id },
        });

        if (!job) {
          return res.status(404).json({ error: 'Job not found' });
        }

        res.json({
          id: job.id,
          status: job.status,
          downloadableUrl: job.downloadableUrl,
          error: job.error,
          metadata: job.metadata,
          createdAt: job.createdAt,
          updatedAt: job.updatedAt,
        });
      } catch (error) {
        logger.error('Failed to get job status', { error });
        res.status(500).json({ error: 'Internal server error' });
      }
    });

    // Get job download URL (if available)
    this.app.get('/api/v1/composition-jobs/:id/download', async (req: Request, res: Response) => {
      try {
        const { id } = req.params;

        const job = await this.prisma.videoCompositionJob.findUnique({
          where: { id },
        });

        if (!job) {
          return res.status(404).json({ error: 'Job not found' });
        }

        if (job.status !== 'COMPLETED' || !job.downloadableUrl) {
          return res.status(400).json({ 
            error: 'Video not ready for download',
            status: job.status,
          });
        }

        // Generate fresh signed URL
        const key = `videos/composed-${id}.mp4`;
        const signedUrl = await this.s3Uploader.generateSignedUrl(key);

        res.json({ downloadUrl: signedUrl });
      } catch (error) {
        logger.error('Failed to get download URL', { error });
        res.status(500).json({ error: 'Internal server error' });
      }
    });

    // List jobs with pagination
    this.app.get('/api/v1/composition-jobs', async (req: Request, res: Response) => {
      try {
        const page = parseInt(req.query.page as string) || 1;
        const limit = Math.min(parseInt(req.query.limit as string) || 10, 100);
        const statusParam = req.query.status as string;

        const where = statusParam ? { status: statusParam as JobStatus } : {};

        const [jobs, total] = await Promise.all([
          this.prisma.videoCompositionJob.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * limit,
            take: limit,
            select: {
              id: true,
              status: true,
              downloadableUrl: true,
              error: true,
              createdAt: true,
              updatedAt: true,
            },
          }),
          this.prisma.videoCompositionJob.count({ where }),
        ]);

        res.json({
          jobs,
          pagination: {
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
          },
        });
      } catch (error) {
        logger.error('Failed to list jobs', { error });
        res.status(500).json({ error: 'Internal server error' });
      }
    });

    // Delete job (cleanup)
    this.app.delete('/api/v1/composition-jobs/:id', async (req: Request, res: Response) => {
      try {
        const { id } = req.params;

        const job = await this.prisma.videoCompositionJob.findUnique({
          where: { id },
        });

        if (!job) {
          return res.status(404).json({ error: 'Job not found' });
        }

        // Delete from S3 if exists
        if (job.downloadableUrl) {
          const key = `videos/composed-${id}.mp4`;
          try {
            await this.s3Uploader.deleteFile(key);
          } catch (error) {
            logger.warn('Failed to delete S3 file', { key, error });
          }
        }

        // Delete from database
        await this.prisma.videoCompositionJob.delete({
          where: { id },
        });

        res.json({ message: 'Job deleted successfully' });
      } catch (error) {
        logger.error('Failed to delete job', { error });
        res.status(500).json({ error: 'Internal server error' });
      }
    });

    // Get queue stats
    this.app.get('/api/v1/queue/stats', async (req: Request, res: Response) => {
      try {
        const stats = await this.queueService.getQueueStats();
        res.json(stats);
      } catch (error) {
        logger.error('Failed to get queue stats', { error });
        res.status(500).json({ error: 'Internal server error' });
      }
    });

    // API documentation endpoint
    this.app.get('/api-docs', (req: Request, res: Response) => {
      res.json({
        openapi: '3.0.0',
        info: {
          title: 'Video Composer API',
          version: '1.0.0',
          description: 'API for creating and managing video composition jobs',
        },
        servers: [
          {
            url: process.env.API_BASE_URL || 'http://localhost:3000',
            description: 'Development server',
          },
        ],
        paths: {
          '/api/v1/composition-jobs': {
            post: {
              summary: 'Create a new video composition job',
              requestBody: {
                required: true,
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      required: ['originalVideoUrl', 'captionData'],
                      properties: {
                        originalVideoUrl: { type: 'string', format: 'url' },
                        captionData: {
                          type: 'array',
                          items: {
                            type: 'object',
                            required: ['startTime', 'endTime', 'text'],
                            properties: {
                              startTime: { type: 'number' },
                              endTime: { type: 'number' },
                              text: { type: 'string' },
                            },
                          },
                        },
                        voiceoverUrl: { type: 'string', format: 'url' },
                        originalAudioUrl: { type: 'string', format: 'url' },
                      },
                    },
                  },
                },
              },
              responses: {
                201: {
                  description: 'Job created successfully',
                },
                400: {
                  description: 'Invalid input data',
                },
              },
            },
            get: {
              summary: 'List video composition jobs',
              parameters: [
                { name: 'page', in: 'query', schema: { type: 'integer' } },
                { name: 'limit', in: 'query', schema: { type: 'integer' } },
                { name: 'status', in: 'query', schema: { type: 'string' } },
              ],
              responses: {
                200: {
                  description: 'List of jobs',
                },
              },
            },
          },
          '/api/v1/composition-jobs/{id}': {
            get: {
              summary: 'Get job status',
              parameters: [
                { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
              ],
              responses: {
                200: { description: 'Job details' },
                404: { description: 'Job not found' },
              },
            },
            delete: {
              summary: 'Delete job',
              parameters: [
                { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
              ],
              responses: {
                200: { description: 'Job deleted' },
                404: { description: 'Job not found' },
              },
            },
          },
          '/api/v1/composition-jobs/{id}/download': {
            get: {
              summary: 'Get download URL for completed video',
              parameters: [
                { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
              ],
              responses: {
                200: { description: 'Download URL' },
                400: { description: 'Video not ready' },
                404: { description: 'Job not found' },
              },
            },
          },
        },
      });
    });
  }

  async start(port: number = 3000): Promise<void> {
    await this.prisma.$connect();
    await this.s3Uploader.initialize();
    
    this.app.listen(port, () => {
      logger.info(`API server started on port ${port}`);
    });
  }

  async stop(): Promise<void> {
    await Promise.all([
      this.prisma.$disconnect(),
      this.queueService.close(),
    ]);
  }
}
