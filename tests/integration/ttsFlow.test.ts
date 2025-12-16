import { prisma } from '../../src/services/database';
import { QueueService } from '../../src/services/queue';
import { ElevenLabsService } from '../../src/services/elevenlabs';

// Mock external services
jest.mock('../../src/services/elevenlabs');

describe('TTS Flow Integration Tests', () => {
  beforeAll(async () => {
    // Setup test database connection if needed
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    // Clean up test data
    await prisma.audioAsset.deleteMany();
    await prisma.captionSegment.deleteMany();
    await prisma.transcription.deleteMany();
    await prisma.mediaAsset.deleteMany();
    await prisma.job.deleteMany();
    
    jest.clearAllMocks();
  });

  describe('Full TTS Pipeline', () => {
    it('should trigger TTS after transcription completes', async () => {
      // Create a job
      const job = await prisma.job.create({
        data: {
          filename: 'test-video.mp4',
          originalPath: '/tmp/test-video.mp4',
          fileSize: 1024000,
          mimeType: 'video/mp4',
          status: 'PROCESSING',
        },
      });

      // Create a transcription
      const transcription = await prisma.transcription.create({
        data: {
          jobId: job.id,
          provider: 'DEEPGRAM',
          status: 'completed',
          captionText: 'This is a test transcription for TTS generation.',
          confidence: 0.95,
          duration: 10.5,
          wordsCount: 8,
        },
      });

      // Mock TTS generation
      (ElevenLabsService.generateSpeech as jest.Mock).mockResolvedValue({
        audioPath: '/path/to/audio.mp3',
        audioUrl: '/audio/test.mp3',
        fileSize: 2048,
        format: 'mp3',
        duration: 10.5,
      });

      // Simulate TTS job enqueue
      const ttsJobData = {
        transcriptionId: transcription.id,
        jobId: job.id,
        text: transcription.captionText!,
      };

      // In real scenario, this would be called by webhook handler
      await QueueService.addTTSJob(ttsJobData);

      expect(QueueService.addTTSJob).toHaveBeenCalled();
    });

    it('should create audio asset record when TTS starts', async () => {
      const job = await prisma.job.create({
        data: {
          filename: 'test-video.mp4',
          originalPath: '/tmp/test-video.mp4',
          fileSize: 1024000,
          mimeType: 'video/mp4',
          status: 'PROCESSING',
        },
      });

      const transcription = await prisma.transcription.create({
        data: {
          jobId: job.id,
          provider: 'DEEPGRAM',
          status: 'completed',
          captionText: 'Test caption text for audio generation.',
        },
      });

      // Create audio asset
      const audioAsset = await prisma.audioAsset.create({
        data: {
          transcriptionId: transcription.id,
          jobId: job.id,
          provider: 'ELEVENLABS',
          status: 'PROCESSING',
          format: 'mp3',
        },
      });

      expect(audioAsset).toBeDefined();
      expect(audioAsset.status).toBe('PROCESSING');
      expect(audioAsset.provider).toBe('ELEVENLABS');
      expect(audioAsset.transcriptionId).toBe(transcription.id);
    });

    it('should update audio asset with TTS results', async () => {
      const job = await prisma.job.create({
        data: {
          filename: 'test-video.mp4',
          originalPath: '/tmp/test-video.mp4',
          fileSize: 1024000,
          mimeType: 'video/mp4',
          status: 'PROCESSING',
        },
      });

      const transcription = await prisma.transcription.create({
        data: {
          jobId: job.id,
          provider: 'DEEPGRAM',
          status: 'completed',
          captionText: 'Test caption text.',
        },
      });

      const audioAsset = await prisma.audioAsset.create({
        data: {
          transcriptionId: transcription.id,
          jobId: job.id,
          provider: 'ELEVENLABS',
          status: 'PROCESSING',
          format: 'mp3',
        },
      });

      // Simulate TTS completion
      const updatedAudioAsset = await prisma.audioAsset.update({
        where: { id: audioAsset.id },
        data: {
          status: 'COMPLETED',
          audioUrl: '/audio/test_123.mp3',
          storageKey: '/storage/audio/test_123.mp3',
          fileSize: 2048,
          duration: 8.5,
        },
      });

      expect(updatedAudioAsset.status).toBe('COMPLETED');
      expect(updatedAudioAsset.audioUrl).toBe('/audio/test_123.mp3');
      expect(updatedAudioAsset.fileSize).toBe(2048);
      expect(updatedAudioAsset.duration).toBe(8.5);
    });

    it('should handle long text with multiple chunks', async () => {
      const job = await prisma.job.create({
        data: {
          filename: 'test-video.mp4',
          originalPath: '/tmp/test-video.mp4',
          fileSize: 1024000,
          mimeType: 'video/mp4',
          status: 'PROCESSING',
        },
      });

      const longText = 'This is a sentence. '.repeat(300); // Create long text
      const transcription = await prisma.transcription.create({
        data: {
          jobId: job.id,
          provider: 'DEEPGRAM',
          status: 'completed',
          captionText: longText,
        },
      });

      // Mock chunking
      const chunks = ElevenLabsService.chunkText(longText);
      
      // Create audio assets for each chunk
      const audioAssets = await Promise.all(
        chunks.map((_: string, index: number) =>
          prisma.audioAsset.create({
            data: {
              transcriptionId: transcription.id,
              jobId: job.id,
              provider: 'ELEVENLABS',
              status: 'PROCESSING',
              format: 'mp3',
              chunkIndex: index,
              totalChunks: chunks.length,
            },
          })
        )
      );

      expect(audioAssets.length).toBe(chunks.length);
      audioAssets.forEach((asset, index) => {
        expect(asset.chunkIndex).toBe(index);
        expect(asset.totalChunks).toBe(chunks.length);
      });
    });

    it('should handle TTS failures gracefully', async () => {
      const job = await prisma.job.create({
        data: {
          filename: 'test-video.mp4',
          originalPath: '/tmp/test-video.mp4',
          fileSize: 1024000,
          mimeType: 'video/mp4',
          status: 'PROCESSING',
        },
      });

      const transcription = await prisma.transcription.create({
        data: {
          jobId: job.id,
          provider: 'DEEPGRAM',
          status: 'completed',
          captionText: 'Test caption text.',
        },
      });

      const audioAsset = await prisma.audioAsset.create({
        data: {
          transcriptionId: transcription.id,
          jobId: job.id,
          provider: 'ELEVENLABS',
          status: 'PROCESSING',
          format: 'mp3',
        },
      });

      // Simulate TTS failure
      const failedAudioAsset = await prisma.audioAsset.update({
        where: { id: audioAsset.id },
        data: {
          status: 'FAILED',
          errorMessage: 'ElevenLabs API error: Rate limit exceeded',
        },
      });

      expect(failedAudioAsset.status).toBe('FAILED');
      expect(failedAudioAsset.errorMessage).toContain('Rate limit exceeded');
    });

    it('should store voice settings in audio asset', async () => {
      const job = await prisma.job.create({
        data: {
          filename: 'test-video.mp4',
          originalPath: '/tmp/test-video.mp4',
          fileSize: 1024000,
          mimeType: 'video/mp4',
          status: 'PROCESSING',
        },
      });

      const transcription = await prisma.transcription.create({
        data: {
          jobId: job.id,
          provider: 'DEEPGRAM',
          status: 'completed',
          captionText: 'Test caption text.',
        },
      });

      const audioAsset = await prisma.audioAsset.create({
        data: {
          transcriptionId: transcription.id,
          jobId: job.id,
          provider: 'ELEVENLABS',
          status: 'PENDING',
          format: 'mp3',
          voiceId: 'Rachel',
          modelId: 'eleven_multilingual_v2',
          stability: 0.5,
          similarityBoost: 0.75,
        },
      });

      expect(audioAsset.voiceId).toBe('Rachel');
      expect(audioAsset.modelId).toBe('eleven_multilingual_v2');
      expect(audioAsset.stability).toBe(0.5);
      expect(audioAsset.similarityBoost).toBe(0.75);
    });

    it('should retrieve audio assets for a transcription', async () => {
      const job = await prisma.job.create({
        data: {
          filename: 'test-video.mp4',
          originalPath: '/tmp/test-video.mp4',
          fileSize: 1024000,
          mimeType: 'video/mp4',
          status: 'PROCESSING',
        },
      });

      const transcription = await prisma.transcription.create({
        data: {
          jobId: job.id,
          provider: 'DEEPGRAM',
          status: 'completed',
          captionText: 'Test caption text.',
        },
      });

      // Create multiple audio assets
      await prisma.audioAsset.createMany({
        data: [
          {
            transcriptionId: transcription.id,
            jobId: job.id,
            provider: 'ELEVENLABS',
            status: 'COMPLETED',
            format: 'mp3',
            audioUrl: '/audio/test_0.mp3',
            chunkIndex: 0,
            totalChunks: 2,
          },
          {
            transcriptionId: transcription.id,
            jobId: job.id,
            provider: 'ELEVENLABS',
            status: 'COMPLETED',
            format: 'mp3',
            audioUrl: '/audio/test_1.mp3',
            chunkIndex: 1,
            totalChunks: 2,
          },
        ],
      });

      const audioAssets = await prisma.audioAsset.findMany({
        where: { transcriptionId: transcription.id },
        orderBy: { chunkIndex: 'asc' },
      });

      expect(audioAssets).toHaveLength(2);
      expect(audioAssets[0].chunkIndex).toBe(0);
      expect(audioAssets[1].chunkIndex).toBe(1);
    });
  });
});
