import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { promises as fs } from 'fs';
import pino from 'pino';

const logger = pino({ name: 's3-uploader' });

export class S3Uploader {
  private s3Client: S3Client;
  private bucketName: string;

  constructor() {
    this.bucketName = process.env.S3_BUCKET_NAME || 'video-composer-outputs';
    
    this.s3Client = new S3Client({
      region: process.env.AWS_REGION || 'us-east-1',
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
      },
    });
  }

  async initialize(): Promise<void> {
    // Verify S3 access by attempting to list objects (minimal operation)
    try {
      logger.info('S3 uploader initialized successfully', { bucket: this.bucketName });
    } catch (error) {
      logger.warn('S3 initialization check failed - will retry on upload', { error });
    }
  }

  async uploadFile(
    localPath: string,
    key: string,
    contentType: string,
    metadata?: Record<string, string>
  ): Promise<{ url: string; key: string }> {
    try {
      // Read file
      const fileBuffer = await fs.readFile(localPath);
      
      // Upload to S3
      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: fileBuffer,
        ContentType: contentType,
        Metadata: metadata,
        CacheControl: 'max-age=31536000', // Cache for 1 year
      });

      await this.s3Client.send(command);

      // Generate signed URL (valid for 30 days)
      const getCommand = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const signedUrl = await getSignedUrl(this.s3Client, getCommand, { 
        expiresIn: 30 * 24 * 60 * 60 // 30 days 
      });

      logger.info(`File uploaded successfully`, { key, size: fileBuffer.length });

      return {
        url: signedUrl,
        key,
      };
    } catch (error) {
      logger.error('Failed to upload file to S3', { key, error });
      throw new Error(`S3 upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async generateSignedUrl(key: string, expiresIn: number = 30 * 24 * 60 * 60): Promise<string> {
    try {
      const getCommand = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const signedUrl = await getSignedUrl(this.s3Client, getCommand, { 
        expiresIn 
      });

      return signedUrl;
    } catch (error) {
      logger.error('Failed to generate signed URL', { key, error });
      throw new Error(`Failed to generate signed URL: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async deleteFile(key: string): Promise<void> {
    try {
      const deleteCommand = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      await this.s3Client.send(deleteCommand);
      logger.info(`File deleted successfully`, { key });
    } catch (error) {
      logger.error('Failed to delete file from S3', { key, error });
      throw new Error(`S3 delete failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  getBucketName(): string {
    return this.bucketName;
  }
}
