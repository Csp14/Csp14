import config from '../config';
import { TranscriptionResult, CaptionSegment, AssemblyAIResponse } from '../types';
import { createTranscriptionLogger } from '../utils/logger';

export class AssemblyAIService {
  private static readonly BASE_URL = 'https://api.assemblyai.com/v2';

  /**
   * Submit audio for transcription to AssemblyAI
   */
  static async submitTranscription(
    audioUrl: string,
    jobId: string,
    webhookUrl?: string
  ): Promise<string> {
    const logger = createTranscriptionLogger(jobId, 'ASSEMBLYAI');

    try {
      logger.info('Submitting to AssemblyAI', { audioUrl });

      const response = await fetch(`${this.BASE_URL}/transcript`, {
        method: 'POST',
        headers: {
          'Authorization': config.ASSEMBLYAI_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          audio_url: audioUrl,
          speaker_labels: true,
          auto_chapters: true,
          punctuate: true,
          format_text: true,
          webhook_url: webhookUrl,
          confidence_threshold: 0.5,
          language_detection: true,
          auto_highlights: true,
          word_boost: [],
          boost_param: 'default',
          filter_profanity: false,
          custom_spelling: [],
          // Enable word-level timestamps
          word_timestamps: true,
          speed_boost: false,
        }),
      });

      if (!response.ok) {
        throw new Error(`AssemblyAI API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      logger.info('AssemblyAI transcription submitted', { transcriptId: data.id });

      return data.id;
    } catch (error) {
      logger.error('Failed to submit to AssemblyAI', { error });
      throw new Error(`AssemblyAI submission failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get transcription results from AssemblyAI
   */
  static async getTranscription(
    transcriptId: string,
    jobId: string
  ): Promise<TranscriptionResult> {
    const logger = createTranscriptionLogger(jobId, 'ASSEMBLYAI');

    try {
      logger.info('Fetching AssemblyAI results', { transcriptId });

      const response = await fetch(`${this.BASE_URL}/transcript/${transcriptId}`, {
        method: 'GET',
        headers: {
          'Authorization': config.ASSEMBLYAI_API_KEY,
        },
      });

      if (!response.ok) {
        throw new Error(`AssemblyAI API error: ${response.status} ${response.statusText}`);
      }

      const data: AssemblyAIResponse = await response.json();
      
      return this.parseResponse(data, jobId);
    } catch (error) {
      logger.error('Failed to get AssemblyAI results', { transcriptId, error });
      throw new Error(`AssemblyAI results failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Parse AssemblyAI response into our format
   */
  private static parseResponse(
    data: AssemblyAIResponse,
    jobId: string
  ): TranscriptionResult {
    const logger = createTranscriptionLogger(jobId, 'ASSEMBLYAI');

    try {
      if (!data.text) {
        throw new Error('No transcription text found');
      }

      // Create caption segments from words
      const segments: CaptionSegment[] = [];
      if (data.words && data.words.length > 0) {
        let currentSegment: CaptionSegment | null = null;
        const wordsPerSegment = 10;
        
        for (let i = 0; i < data.words.length; i++) {
          const word = data.words[i];
          
          // Start new segment every wordsPerSegment words
          if (!currentSegment || currentSegment.words!.length >= wordsPerSegment) {
            // Add previous segment if exists
            if (currentSegment) {
              segments.push({ ...currentSegment });
            }
            
            currentSegment = {
              startTime: word.start / 1000, // Convert to seconds
              endTime: word.end / 1000, // Convert to seconds
              text: word.text,
              confidence: word.confidence,
              words: [{
                word: word.text,
                startTime: word.start / 1000,
                endTime: word.end / 1000,
                confidence: word.confidence,
              }],
            };
          } else {
            // Add to current segment
            currentSegment.text += ` ${word.text}`;
            currentSegment.endTime = word.end / 1000;
            currentSegment.words!.push({
              word: word.text,
              startTime: word.start / 1000,
              endTime: word.end / 1000,
              confidence: word.confidence,
            });
          }
        }

        // Add final segment
        if (currentSegment) {
          segments.push(currentSegment);
        }
      } else {
        // Create a single segment with the entire text
        segments.push({
          startTime: 0,
          endTime: (data.audio_duration || 0) / 1000,
          text: data.text,
          confidence: data.confidence,
        });
      }

      const result: TranscriptionResult = {
        provider: 'ASSEMBLYAI',
        transcriptionId: data.id,
        status: data.status,
        captionText: data.text,
        confidence: data.confidence,
        duration: (data.audio_duration || 0) / 1000, // Convert to seconds
        wordsCount: data.words?.length || 0,
        segments,
      };

      logger.info('AssemblyAI response parsed', { 
        transcriptLength: data.text.length,
        segmentsCount: segments.length,
        wordsCount: data.words?.length || 0,
      });

      return result;
    } catch (error) {
      logger.error('Failed to parse AssemblyAI response', { error });
      throw new Error(`Failed to parse AssemblyAI response: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Handle webhook from AssemblyAI
   */
  static handleWebhook(webhookData: any): {
    transcriptionId: string;
    status: string;
    isCompleted: boolean;
  } {
    return {
      transcriptionId: webhookData.id || '',
      status: webhookData.status || 'unknown',
      isCompleted: webhookData.status === 'completed',
    };
  }
}

export default AssemblyAIService;
