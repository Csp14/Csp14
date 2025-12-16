import { AssetDownloader } from '../../src/services/asset-downloader';
import axios from 'axios';
import { promises as fs } from 'fs';
import { join } from 'path';

// Mock axios
jest.mock('axios');

describe('AssetDownloader', () => {
  let assetDownloader: AssetDownloader;
  let tempDir: string;

  beforeEach(() => {
    tempDir = '/tmp/test-downloads';
    assetDownloader = new AssetDownloader(tempDir);
  });

  afterEach(async () => {
    // Cleanup test files
    try {
      await fs.rmdir(tempDir, { recursive: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe('initialize', () => {
    it('should create download directories', async () => {
      await assetDownloader.initialize();
      
      expect(await fs.access(join(tempDir, 'videos'))).toBeUndefined();
      expect(await fs.access(join(tempDir, 'audio'))).toBeUndefined();
      expect(await fs.access(join(tempDir, 'temp'))).toBeUndefined();
    });
  });

  describe('downloadAsset', () => {
    const mockUrl = 'https://example.com/test.mp4';
    const mockFileContent = 'mock video content';

    it('should download asset successfully', async () => {
      const mockResponse = {
        data: {
          pipe: jest.fn(),
          on: jest.fn((event, handler) => {
            if (event === 'end') {
              setImmediate(handler);
            }
            return mockResponse.data;
          }),
        },
      };

      (axios.get as jest.Mock).mockResolvedValue(mockResponse);
      
      // Mock fs.open and fs.write
      const mockWriteStream = {
        write: jest.fn(),
        end: jest.fn(),
        close: jest.fn(),
      };
      
      jest.spyOn(fs, 'open').mockResolvedValue(mockWriteStream as any);
      jest.spyOn(fs, 'unlink').mockResolvedValue(undefined);

      const result = await assetDownloader.downloadAsset(mockUrl);

      expect(result).toEqual({
        localPath: expect.stringContaining(tempDir),
        originalUrl: mockUrl,
        filename: expect.stringMatching(/^[0-9a-f-]+-test\.mp4$/),
      });

      expect(axios.get).toHaveBeenCalledWith(mockUrl, {
        responseType: 'stream',
        timeout: 300000,
      });
    });

    it('should handle download errors', async () => {
      const error = new Error('Download failed');
      (axios.get as jest.Mock).mockRejectedValue(error);

      await expect(assetDownloader.downloadAsset(mockUrl)).rejects.toThrow('Failed to download asset');
    });
  });
});
