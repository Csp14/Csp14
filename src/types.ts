export type ProcessingStatus = 'idle' | 'uploading' | 'processing' | 'ready' | 'error';

export interface VideoData {
  id: string;
  filename: string;
  url?: string;
  captions?: string;
  voiceoverUrl?: string;
  status: ProcessingStatus;
  progress?: number; // 0-100
}
