import Mux from '@mux/mux-node';
import config from '../config';
import { MuxAssetData } from '../types';
import { createUploadLogger } from '../utils/logger';

const mux = new Mux({
  tokenId: config.MUX_TOKEN_ID,
  tokenSecret: config.MUX_TOKEN_SECRET,
});

const { Video } = mux;

export class MuxService {
  /**
   * Upload a video file to Mux
   */
  static async uploadVideo(
    fileBuffer: Buffer,
    filename: string,
    jobId: string
  ): Promise<MuxAssetData> {
    const logger = createUploadLogger(jobId);

    try {
      logger.info('Starting Mux upload', { filename });

      // Create asset directly from buffer
      const asset = await Video.Assets.create({
        input: [
          {
            source: 'url',
            url: `data:video/mp4;base64,${fileBuffer.toString('base64')}`,
          },
        ],
        playback_policy: ['public'],
        mp4_support: 'standard',
      });

      logger.info('Mux asset created', { 
        assetId: asset.id, 
        playbackId: asset.playback_ids?.[0]?.id 
      });

      return {
        assetId: asset.id,
        playbackId: asset.playback_ids?.[0]?.id,
        duration: asset.duration,
        width: asset.width,
        height: asset.height,
        aspectRatio: asset.aspect_ratio,
        frameRate: asset.frame_rate,
        status: asset.status,
      };
    } catch (error) {
      logger.error('Failed to upload to Mux', { error });
      throw new Error(`Mux upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get asset details from Mux
   */
  static async getAsset(assetId: string, jobId: string): Promise<MuxAssetData | null> {
    const logger = createUploadLogger(jobId);

    try {
      const asset = await Video.Assets.get(assetId);
      
      logger.info('Retrieved Mux asset', { assetId, status: asset.status });

      return {
        assetId: asset.id,
        playbackId: asset.playback_ids?.[0]?.id,
        duration: asset.duration,
        width: asset.width,
        height: asset.height,
        aspectRatio: asset.aspect_ratio,
        frameRate: asset.frame_rate,
        status: asset.status,
      };
    } catch (error) {
      logger.error('Failed to get Mux asset', { assetId, error });
      return null;
    }
  }

  /**
   * Delete asset from Mux
   */
  static async deleteAsset(assetId: string, jobId: string): Promise<boolean> {
    const logger = createUploadLogger(jobId);

    try {
      await Video.Assets.del(assetId);
      logger.info('Deleted Mux asset', { assetId });
      return true;
    } catch (error) {
      logger.error('Failed to delete Mux asset', { assetId, error });
      return false;
    }
  }

  /**
   * Create a direct upload URL for client-side uploads
   */
  static async createDirectUpload(jobId: string) {
    const logger = createUploadLogger(jobId);

    try {
      const upload = await Video.Uploads.create({
        new_asset_settings: {
          playback_policy: ['public'],
          mp4_support: 'standard',
        },
        cors_origin: '*',
      });

      logger.info('Created direct upload URL', { uploadId: upload.id });

      return {
        uploadId: upload.id,
        uploadUrl: upload.url,
      };
    } catch (error) {
      logger.error('Failed to create direct upload', { error });
      throw new Error(`Failed to create direct upload: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}

export default MuxService;
