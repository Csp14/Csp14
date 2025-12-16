export interface JobData {
  jobId: string;
  filename: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
}

export interface MuxAssetData {
  assetId: string;
  playbackId?: string;
  duration?: number;
  width?: number;
  height?: number;
  aspectRatio?: string;
  frameRate?: number;
  status?: string;
}

export interface TranscriptionResult {
  provider: 'DEEPGRAM' | 'ASSEMBLYAI';
  transcriptionId: string;
  status: string;
  captionText?: string;
  confidence?: number;
  language?: string;
  duration?: number;
  wordsCount?: number;
  cost?: number;
  processingTime?: number;
  segments?: CaptionSegment[];
}

export interface CaptionSegment {
  startTime: number;
  endTime: number;
  text: string;
  confidence?: number;
  speaker?: string;
  words?: Array<{
    word: string;
    startTime: number;
    endTime: number;
    confidence: number;
  }>;
}

export interface DeepgramResponse {
  results?: {
    channels?: Array<{
      alternatives?: Array<{
        transcript: string;
        confidence: number;
      }>;
    }>;
  };
  metadata?: {
    request_id: string;
    duration: number;
  };
}

export interface AssemblyAIResponse {
  id: string;
  status: string;
  text?: string;
  confidence?: number;
  audio_duration?: number;
  words?: Array<{
    start: number;
    end: number;
    confidence: number;
    text: string;
  }>;
  auto_chapters?: Array<{
    summary: string;
    headline: string;
    start: number;
    end: number;
  }>;
}

export interface QueueJob {
  name: string;
  data: JobData;
  opts?: {
    attempts?: number;
    backoff?: {
      type: string;
      delay: number;
    };
  };
}

export interface APIResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}
