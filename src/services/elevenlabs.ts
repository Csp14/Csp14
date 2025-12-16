import { ElevenLabsClient } from 'elevenlabs-node';
import * as fs from 'fs';
import * as path from 'path';
import config from '../config';
import { logger } from '../utils/logger';

export interface TTSOptions {
  voiceId?: string;
  modelId?: string;
  stability?: number;
  similarityBoost?: number;
}

export interface TTSResult {
  audioPath: string;
  audioUrl: string;
  duration?: number;
  fileSize: number;
  format: string;
}

export class ElevenLabsService {
  private static client: ElevenLabsClient | null = null;
  private static MAX_TEXT_LENGTH = 5000; // ElevenLabs text limit per request

  private static getClient(): ElevenLabsClient {
    if (!this.client) {
      this.client = new ElevenLabsClient({
        apiKey: config.ELEVENLABS_API_KEY,
      });
    }
    return this.client;
  }

  /**
   * Split text into chunks that fit within ElevenLabs' character limit
   */
  static chunkText(text: string, maxLength: number = this.MAX_TEXT_LENGTH): string[] {
    if (text.length <= maxLength) {
      return [text];
    }

    const chunks: string[] = [];
    const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
    let currentChunk = '';

    for (const sentence of sentences) {
      if (sentence.length > maxLength) {
        // If a single sentence is too long, split by words
        const words = sentence.split(' ');
        for (const word of words) {
          if ((currentChunk + ' ' + word).length > maxLength) {
            if (currentChunk) {
              chunks.push(currentChunk.trim());
              currentChunk = word;
            } else {
              // Even a single word is too long, force it
              chunks.push(word);
            }
          } else {
            currentChunk += (currentChunk ? ' ' : '') + word;
          }
        }
      } else if ((currentChunk + ' ' + sentence).length > maxLength) {
        if (currentChunk) {
          chunks.push(currentChunk.trim());
        }
        currentChunk = sentence;
      } else {
        currentChunk += (currentChunk ? ' ' : '') + sentence;
      }
    }

    if (currentChunk) {
      chunks.push(currentChunk.trim());
    }

    return chunks;
  }

  /**
   * Generate speech from text using ElevenLabs
   */
  static async generateSpeech(
    text: string,
    jobId: string,
    options: TTSOptions = {}
  ): Promise<TTSResult> {
    try {
      const client = this.getClient();
      
      const voiceId = options.voiceId || config.ELEVENLABS_VOICE_ID || 'Rachel';
      const modelId = options.modelId || config.ELEVENLABS_MODEL_ID;
      const stability = options.stability ?? config.ELEVENLABS_VOICE_STABILITY;
      const similarityBoost = options.similarityBoost ?? config.ELEVENLABS_VOICE_SIMILARITY_BOOST;

      logger.info('Generating speech with ElevenLabs', {
        jobId,
        textLength: text.length,
        voiceId,
        modelId,
      });

      // Ensure storage directory exists
      const storagePath = path.resolve(config.STORAGE_PATH);
      if (!fs.existsSync(storagePath)) {
        fs.mkdirSync(storagePath, { recursive: true });
      }

      // Generate unique filename
      const timestamp = Date.now();
      const filename = `tts_${jobId}_${timestamp}.mp3`;
      const audioPath = path.join(storagePath, filename);

      // Generate audio stream
      const audioStream = await client.generate({
        voice: voiceId,
        text,
        model_id: modelId,
        voice_settings: {
          stability,
          similarity_boost: similarityBoost,
        },
      });

      // Write audio stream to file
      const writeStream = fs.createWriteStream(audioPath);
      
      await new Promise<void>((resolve, reject) => {
        audioStream.pipe(writeStream);
        audioStream.on('error', reject);
        writeStream.on('error', reject);
        writeStream.on('finish', resolve);
      });

      // Get file stats
      const stats = fs.statSync(audioPath);
      
      // Calculate relative URL (assuming a static file server)
      const audioUrl = `/audio/${filename}`;

      logger.info('Speech generation completed', {
        jobId,
        audioPath,
        fileSize: stats.size,
      });

      return {
        audioPath,
        audioUrl,
        fileSize: stats.size,
        format: 'mp3',
      };
    } catch (error) {
      logger.error('ElevenLabs speech generation failed', {
        jobId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw new Error(
        `ElevenLabs TTS failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Generate speech for long text by chunking
   */
  static async generateSpeechChunked(
    text: string,
    jobId: string,
    options: TTSOptions = {}
  ): Promise<TTSResult[]> {
    const chunks = this.chunkText(text);
    
    logger.info('Generating speech in chunks', {
      jobId,
      totalChunks: chunks.length,
      textLength: text.length,
    });

    const results: TTSResult[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunkJobId = `${jobId}_chunk${i}`;
      const result = await this.generateSpeech(chunks[i], chunkJobId, options);
      results.push(result);
    }

    return results;
  }

  /**
   * Get available voices from ElevenLabs
   */
  static async getVoices(): Promise<any[]> {
    try {
      const client = this.getClient();
      const voices = await client.getVoices();
      return voices.voices || [];
    } catch (error) {
      logger.error('Failed to fetch ElevenLabs voices', { error });
      throw new Error(
        `Failed to fetch voices: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }
}

export default ElevenLabsService;
