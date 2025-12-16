import { Deepgram } from '@prisma/client';
import config from '../config';
import { TranscriptionResult, CaptionSegment, DeepgramResponse } from '../types';
import { createTranscriptionLogger } from '../utils/logger';

export class DeepgramService {
  private static readonly BASE_URL = 'https://api.deepgram.com/v1';

  /**
   * Submit audio for transcription to Deepgram
   */
  static async submitTranscription(
    audioUrl: string,
    jobId: string,
    webhookUrl?: string
  ): Promise<string> {
    const logger = createTranscriptionLogger(jobId, 'DEEPGRAM');

    try {
      logger.info('Submitting to Deepgram', { audioUrl });

      const response = await fetch(`${this.BASE_URL}/listen`, {
        method: 'POST',
        headers: {
          'Authorization': `Token ${config.DEEPGRAM_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: audioUrl,
          model: 'nova',
          language: 'en',
          smart_format: true,
          punctuate: true,
          diarize: true,
          paragraphs: true,
          utterances: true,
          webhooks: webhookUrl ? { 
            endpoint: webhookUrl,
            type: 'results',
          } : undefined,
          alternatives: 1,
          channel: 0,
          // Enable word-level timestamps and confidence
          words: true,
          confidence_threshold: 0.5,
        }),
      });

      if (!response.ok) {
        throw new Error(`Deepgram API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      logger.info('Deepgram transcription submitted', { requestId: data.request_id });

      return data.request_id || data.metadata?.request_id || '';
    } catch (error) {
      logger.error('Failed to submit to Deepgram', { error });
      throw new Error(`Deepgram submission failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get transcription results from Deepgram
   */
  static async getTranscription(
    requestId: string,
    jobId: string
  ): Promise<TranscriptionResult> {
    const logger = createTranscriptionLogger(jobId, 'DEEPGRAM');

    try {
      logger.info('Fetching Deepgram results', { requestId });

      const response = await fetch(`${this.BASE_URL}/listen/${requestId}`, {
        method: 'GET',
        headers: {
          'Authorization': `Token ${config.DEEPGRAM_API_KEY}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Deepgram API error: ${response.status} ${response.statusText}`);
      }

      const data: DeepgramResponse = await response.json();
      
      return this.parseResponse(data, requestId, jobId);
    } catch (error) {
      logger.error('Failed to get Deepgram results', { requestId, error });
      throw new Error(`Deepgram results failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Parse Deepgram response into our format
   */
  private static parseResponse(
    data: DeepgramResponse,
    requestId: string,
    jobId: string
  ): TranscriptionResult {
    const logger = createTranscriptionLogger(jobId, 'DEEPGRAM');

    try {
      const channel = data.results?.channels?.[0];
      const alternative = channel?.alternatives?.[0];
      
      if (!alternative) {
        throw new Error('No transcription results found');
      }

      // Extract words with timestamps for segments
      const segments: CaptionSegment[] = [];
      if (data.results?.alternatives?.[0]?.words) {
        let currentSegment: CaptionSegment | null = null;
        const words = data.results.alternatives[0].words;
        
        for (let i = 0; i < words.length; i++) {
          const word = words[i];
          const text = word.word.trim();
          
          if (text && (word.startTime !== undefined && word.endTime !== undefined)) {
            // Start new segment or add to current
            if (!currentSegment) {
              currentSegment = {
                startTime: word.startTime,
                endTime: word.endTime,
                text: text,
                confidence: word.confidence,
                words: [{
                  word: text,
                  startTime: word.startTime,
                  endTime: word.endTime,
                  confidence: word.confidence,
                }],
              };
            } else {
              // Add to current segment
              currentSegment.text += ` ${text}`;
              currentSegment.endTime = word.endTime;
              currentSegment.words?.push({
                word: text,
                startTime: word.startTime,
                endTime: word.endTime,
                confidence: word.confidence,
              });
            }

            // Split into segments every ~10 words or at sentence boundaries
            if (currentSegment.words && currentSegment.words.length >= 10 && 
                (text.endsWith('.') || text.endsWith('!') || text.endsWith('?'))) {
              segments.push({ ...currentSegment });
              currentSegment = null;
            }
          }
        }

        // Add final segment
        if (currentSegment) {
          segments.push(currentSegment);
        }
      }

      const result: TranscriptionResult = {
        provider: 'DEEPGRAM',
        transcriptionId: requestId,
        status: 'completed',
        captionText: alternative.transcript,
        confidence: alternative.confidence,
        duration: data.metadata?.duration,
        wordsCount: segments.reduce((sum, seg) => sum + (seg.words?.length || 0), 0),
        segments,
      };

      logger.info('Deepgram response parsed', { 
        transcriptLength: alternative.transcript.length,
        segmentsCount: segments.length,
      });

      return result;
    } catch (error) {
      logger.error('Failed to parse Deepgram response', { error });
      throw new Error(`Failed to parse Deepgram response: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Handle webhook from Deepgram
   */
  static handleWebhook(webhookData: any): {
    transcriptionId: string;
    status: string;
    isCompleted: boolean;
  } {
    return {
      transcriptionId: webhookData.metadata?.request_id || webhookData.request_id || '',
      status: webhookData.type || 'unknown',
      isCompleted: webhookData.type === 'ResultsAvailable',
    };
  }
}

export default DeepgramService;
