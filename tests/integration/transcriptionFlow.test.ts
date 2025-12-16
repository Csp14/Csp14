import request from 'supertest';
import { getApp } from '../../src/testUtils';
import { prisma } from '../../src/services/database';

// Mock the entire external service modules
jest.mock('../../src/services/mux');
jest.mock('../../src/services/deepgram');
jest.mock('../../src/services/assemblyai');

describe('Transcription Flow Integration', () => {
  beforeEach(async () => {
    // Clean database before each test
    await prisma.processingLog.deleteMany({});
    await prisma.captionSegment.deleteMany({});
    await prisma.transcription.deleteMany({});
    await prisma.mediaAsset.deleteMany({});
    await prisma.job.deleteMany({});
  });

  describe('POST /api/upload', () => {
    it('should upload a file and create a transcription job', async () => {
      const fileContent = Buffer.from('fake video content');
      
      const response = await request(app)
        .post('/api/upload')
        .attach('file', fileContent, 'test-video.mp4')
        .expect(201);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          filename: 'test-video.mp4',
          status: 'PENDING',
        },
      });

      expect(response.body.data).toHaveProperty('jobId');
      expect(response.body.data).toHaveProperty('fileSize');
      expect(response.body.data).toHaveProperty('createdAt');

      // Verify job was created in database
      const job = await prisma.job.findUnique({
        where: { id: response.body.data.jobId },
      });

      expect(job).toBeTruthy();
      expect(job?.filename).toBe('test-video.mp4');
      expect(job?.status).toBe('PENDING');
    });

    it('should return error for unsupported file type', async () => {
      const fileContent = Buffer.from('fake document content');
      
      const response = await request(app)
        .post('/api/upload')
        .attach('file', fileContent, 'document.pdf')
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: 'Unsupported file type',
      });
    });

    it('should return error when no file is provided', async () => {
      const response = await request(app)
        .post('/api/upload')
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: 'No file uploaded',
      });
    });
  });

  describe('GET /api/jobs/:jobId', () => {
    beforeEach(async () => {
      // Create a test job
      await prisma.job.create({
        data: {
          id: 'test-job-id',
          filename: 'test-video.mp4',
          originalPath: '/uploads/test-video.mp4',
          fileSize: 1024000,
          mimeType: 'video/mp4',
          status: 'PENDING',
        },
      });
    });

    it('should return job details', async () => {
      const response = await request(app)
        .get('/api/jobs/test-job-id')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          jobId: 'test-job-id',
          filename: 'test-video.mp4',
          status: 'PENDING',
        },
      });
    });

    it('should return 404 for non-existent job', async () => {
      const response = await request(app)
        .get('/api/jobs/non-existent-id')
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        error: 'Job not found',
      });
    });
  });

  describe('GET /api/jobs', () => {
    beforeEach(async () => {
      // Create test jobs
      await prisma.job.createMany({
        data: [
          {
            id: 'job-1',
            filename: 'video1.mp4',
            originalPath: '/uploads/video1.mp4',
            fileSize: 1024000,
            mimeType: 'video/mp4',
            status: 'COMPLETED',
          },
          {
            id: 'job-2',
            filename: 'video2.mp4',
            originalPath: '/uploads/video2.mp4',
            fileSize: 2048000,
            mimeType: 'video/mp4',
            status: 'PROCESSING',
          },
        ],
      });
    });

    it('should return all jobs with pagination', async () => {
      const response = await request(app)
        .get('/api/jobs')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: {
          jobs: expect.arrayContaining([
            expect.objectContaining({
              id: 'job-1',
              filename: 'video1.mp4',
              status: 'COMPLETED',
            }),
            expect.objectContaining({
              id: 'job-2',
              filename: 'video2.mp4',
              status: 'PROCESSING',
            }),
          ]),
          pagination: {
            total: 2,
            limit: 20,
            offset: 0,
            hasMore: false,
          },
        },
      });
    });

    it('should filter jobs by status', async () => {
      const response = await request(app)
        .get('/api/jobs?status=COMPLETED')
        .expect(200);

      expect(response.body.data.jobs).toHaveLength(1);
      expect(response.body.data.jobs[0]).toMatchObject({
        id: 'job-1',
        status: 'COMPLETED',
      });
    });
  });

  describe('Health Check', () => {
    it('should return health status', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        message: 'Transcription Pipeline API is running',
        environment: 'development',
      });
    });
  });
});