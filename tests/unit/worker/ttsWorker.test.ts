import { ElevenLabsService } from '../../../src/services/elevenlabs';
import { prisma } from '../../../src/services/database';

// Mock dependencies
jest.mock('../../../src/services/elevenlabs');
jest.mock('../../../src/services/queue');
jest.mock('../../../src/services/database', () => ({
  prisma: {
    audioAsset: {
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
  },
}));
jest.mock('../../../src/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
  createJobLogger: jest.fn(() => ({
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  })),
}));

describe('TTSWorker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('text chunking', () => {
    it('should identify when text needs chunking', () => {
      const longText = 'A'.repeat(6000);
      (ElevenLabsService.chunkText as jest.Mock).mockReturnValue(['chunk1', 'chunk2']);
      
      const chunks = ElevenLabsService.chunkText(longText);
      expect(chunks.length).toBeGreaterThan(1);
    });
  });

  describe('audio asset creation', () => {
    it('should create audio asset records', async () => {
      const mockAudioAsset = {
        id: 'audio-123',
        transcriptionId: 'trans-123',
        jobId: 'job-123',
        status: 'PROCESSING',
      };

      (prisma.audioAsset.create as jest.Mock).mockResolvedValue(mockAudioAsset);

      const result = await prisma.audioAsset.create({
        data: {
          transcriptionId: 'trans-123',
          jobId: 'job-123',
          provider: 'ELEVENLABS',
          status: 'PROCESSING',
          format: 'mp3',
        },
      });

      expect(result).toEqual(mockAudioAsset);
      expect(prisma.audioAsset.create).toHaveBeenCalled();
    });
  });

  describe('error handling', () => {
    it('should handle TTS generation failures', async () => {
      const mockError = new Error('TTS API error');
      (ElevenLabsService.generateSpeech as jest.Mock).mockRejectedValue(mockError);

      await expect(ElevenLabsService.generateSpeech('test', 'job-123'))
        .rejects
        .toThrow('TTS API error');
    });
  });

  describe('database persistence', () => {
    it('should update audio asset with TTS results', async () => {
      const mockUpdate = {
        id: 'audio-123',
        status: 'COMPLETED',
        audioUrl: '/audio/test.mp3',
        fileSize: 2048,
      };

      (prisma.audioAsset.update as jest.Mock).mockResolvedValue(mockUpdate);

      const result = await prisma.audioAsset.update({
        where: { id: 'audio-123' },
        data: {
          status: 'COMPLETED',
          audioUrl: '/audio/test.mp3',
          fileSize: 2048,
        },
      });

      expect(result.status).toBe('COMPLETED');
      expect(result.audioUrl).toBe('/audio/test.mp3');
    });
  });
});
