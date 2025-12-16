export interface VideoCompositionJob {
  id: string;
  originalVideoUrl: string;
  captionData: CaptionTimingData[];
  voiceoverUrl?: string;
  originalAudioUrl?: string;
  outputFormat: 'mp4';
  status: 'pending' | 'processing' | 'completed' | 'failed';
  downloadableUrl?: string;
  error?: string;
  metadata?: VideoMetadata;
  createdAt: Date;
  updatedAt: Date;
}

export interface CaptionTimingData {
  startTime: number; // in seconds
  endTime: number;   // in seconds
  text: string;
  position?: CaptionPosition;
}

export interface CaptionPosition {
  x: number; // relative position (0-1)
  y: number; // relative position (0-1)
  fontSize?: number;
  fontFamily?: string;
  color?: string;
  backgroundColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
}

export interface VideoMetadata {
  duration: number;
  resolution: {
    width: number;
    height: number;
  };
  frameRate: number;
  aspectRatio: number;
}

export interface FFmpegProcessingOptions {
  outputResolution: {
    width: number;
    height: number;
  };
  safeMargins: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  captionStyle: CaptionStyle;
  audioMixing: AudioMixingOptions;
  encoding: EncodingOptions;
}

export interface CaptionStyle {
  fontFamily: string;
  fontSize: number;
  color: string;
  backgroundColor?: string;
  strokeColor?: string;
  strokeWidth: number;
  lineSpacing: number;
}

export interface AudioMixingOptions {
  voiceoverVolume: number;
  originalAudioVolume: number;
  fadeInDuration: number;
  fadeOutDuration: number;
}

export interface EncodingOptions {
  codec: 'h264';
  bitrate: string;
  preset: 'medium';
  crf: number;
  pixelFormat: 'yuv420p';
}

export interface ProcessingResult {
  success: boolean;
  outputPath?: string;
  fileSize?: number;
  duration?: number;
  error?: string;
}

export interface AssetDownload {
  localPath: string;
  originalUrl: string;
  filename: string;
}
