import { MuxService } from '../../../src/services/mux';
import { Mux } from '@mux/mux-node';

// Mock the Mux module
jest.mock('@mux/mux-node');

describe('MuxService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('uploadVideo', () => {
    it('should upload video successfully', async () => {
      const mockBuffer = Buffer.from('test video data');
      const filename = 'test.mp4';
      const jobId = 'job-123';
      
      const mockAsset = {
        id: 'asset-123',
        playback_ids: [{ id: 'playback-123' }],
        duration: 120.5,
        width: 1920,
        height: 1080,
        aspect_ratio: '16:9',
        frame_rate: 30,
        status: 'ready',
      };

      // @ts-ignore
      (Mux as jest.MockedClass<typeof Mux>).mockImplementation(() => ({
        Video: {
          Assets: {
            create: jest.fn().mockResolvedValue(mockAsset),
          },
        },
      }) as any);

      const result = await MuxService.uploadVideo(mockBuffer, filename, jobId);

      expect(result).toEqual({
        assetId: 'asset-123',
        playbackId: 'playback-123',
        duration: 120.5,
        width: 1920,
        height: 1080,
        aspectRatio: '16:9',
        frameRate: 30,
        status: 'ready',
      });
    });

    it('should throw error when upload fails', async () => {
      const mockBuffer = Buffer.from('test video data');
      const filename = 'test.mp4';
      const jobId = 'job-123';

      // @ts-ignore
      (Mux as jest.MockedClass<typeof Mux>).mockImplementation(() => ({
        Video: {
          Assets: {
            create: jest.fn().mockRejectedValue(new Error('Upload failed')),
          },
        },
      }) as any);

      await expect(MuxService.uploadVideo(mockBuffer, filename, jobId))
        .rejects
        .toThrow('Mux upload failed: Upload failed');
    });
  });
});