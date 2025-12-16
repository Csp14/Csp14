import axios from 'axios';
import { promises as fs } from 'fs';
import { join, basename } from 'path';
import { v4 as uuidv4 } from 'uuid';
import { AssetDownload } from '../types';

export class AssetDownloader {
  private downloadDir: string;

  constructor(downloadDir: string = './downloads') {
    this.downloadDir = downloadDir;
  }

  async initialize(): Promise<void> {
    await fs.mkdir(this.downloadDir, { recursive: true });
    await fs.mkdir(join(this.downloadDir, 'videos'), { recursive: true });
    await fs.mkdir(join(this.downloadDir, 'audio'), { recursive: true });
    await fs.mkdir(join(this.downloadDir, 'temp'), { recursive: true });
  }

  async downloadAsset(url: string, type: 'video' | 'audio' | 'temp' = 'video'): Promise<AssetDownload> {
    const filename = `${uuidv4()}-${this.sanitizeFilename(basename(new URL(url).pathname)) || 'asset'}`;
    const subDir = type === 'temp' ? 'temp' : type === 'audio' ? 'audio' : 'videos';
    const localPath = join(this.downloadDir, subDir, filename);

    try {
      const response = await axios.get(url, {
        responseType: 'stream',
        timeout: 300000, // 5 minutes timeout
      });

      const writer = await fs.open(localPath, 'w');
      response.data.pipe(writer);

      await new Promise((resolve, reject) => {
        response.data.on('end', resolve);
        response.data.on('error', reject);
      });

      await writer.close();

      return {
        localPath,
        originalUrl: url,
        filename,
      };
    } catch (error) {
      // Clean up partial download if it exists
      try {
        await fs.unlink(localPath);
      } catch (cleanupError) {
        // Ignore cleanup errors
      }
      
      throw new Error(`Failed to download asset from ${url}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async cleanupAsset(asset: AssetDownload): Promise<void> {
    try {
      await fs.unlink(asset.localPath);
    } catch (error) {
      // Asset might not exist or be already cleaned up
      console.warn(`Failed to cleanup asset ${asset.localPath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private sanitizeFilename(filename: string): string {
    return filename.replace(/[^a-zA-Z0-9.-]/g, '_');
  }

  getDownloadDir(): string {
    return this.downloadDir;
  }
}
