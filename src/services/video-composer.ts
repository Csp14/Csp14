import ffmpeg from 'fluent-ffmpeg';
import { promises as fs } from 'fs';
import { join, dirname } from 'path';
import { ProcessingResult, FFmpegProcessingOptions, CaptionTimingData } from '../types';

export class VideoComposer {
  private tempDir: string;

  constructor(tempDir: string = './temp') {
    this.tempDir = tempDir;
  }

  async initialize(): Promise<void> {
    await fs.mkdir(this.tempDir, { recursive: true });
  }

  async composeVideo(
    videoPath: string,
    captionData: CaptionTimingData[],
    voiceoverPath?: string,
    originalAudioPath?: string,
    options?: Partial<FFmpegProcessingOptions>
  ): Promise<ProcessingResult> {
    const fullOptions = this.getDefaultOptions();
    if (options) {
      Object.assign(fullOptions, options);
    }

    try {
      // First, get video metadata
      const metadata = await this.getVideoMetadata(videoPath);
      
      // Create filter complex for video processing
      const videoFilter = this.buildVideoFilter(metadata, captionData, fullOptions);
      const audioFilter = this.buildAudioFilter(voiceoverPath, originalAudioPath, fullOptions);
      
      const outputPath = join(this.tempDir, `output-${Date.now()}.mp4`);
      
      return new Promise((resolve, reject) => {
        let command = ffmpeg()
          .input(videoPath)
          .videoFilters(videoFilter)
          .outputOptions([
            '-c:v libx264',
            `-preset ${fullOptions.encoding.preset}`,
            `-crf ${fullOptions.encoding.crf}`,
            `-b:v ${fullOptions.encoding.bitrate}`,
            `-pix_fmt ${fullOptions.encoding.pixelFormat}`,
            '-movflags +faststart',
          ]);

        // Add audio inputs and filters
        if (voiceoverPath) {
          command = command.input(voiceoverPath);
        }
        if (originalAudioPath) {
          command = command.input(originalAudioPath);
        }

        // Apply audio filters
        if (audioFilter) {
          command = command.audioFilters(audioFilter);
        }

        command = command
          .outputOptions([
            '-c:a aac',
            '-b:a 128k',
            '-ar 44100',
            '-ac 2',
          ])
          .output(outputPath)
          .on('start', (commandLine) => {
            console.log('FFmpeg command:', commandLine);
          })
          .on('progress', (progress) => {
            console.log('Processing:', progress.percent ? `${progress.percent}%` : 'progressing...');
          })
          .on('end', async () => {
            try {
              const stats = await fs.stat(outputPath);
              resolve({
                success: true,
                outputPath,
                fileSize: stats.size,
              });
            } catch (error) {
              reject(new Error(`Failed to get output file stats: ${error instanceof Error ? error.message : 'Unknown error'}`));
            }
          })
          .on('error', (error) => {
            reject(new Error(`FFmpeg processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`));
          });

        command.run();
      });
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  private async getVideoMetadata(videoPath: string): Promise<any> {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(videoPath, (error, metadata) => {
        if (error) {
          reject(error);
        } else {
          resolve(metadata);
        }
      });
    });
  }

  private buildVideoFilter(metadata: any, captionData: CaptionTimingData[], options: FFmpegProcessingOptions): string[] {
    const filters: string[] = [];

    // Scale video to 9:16 aspect ratio
    const outputWidth = options.outputResolution.width;
    const outputHeight = options.outputResolution.height;
    
    filters.push(`scale=${outputWidth}:${outputHeight}:force_original_aspect_ratio=decrease`);
    filters.push(`pad=${outputWidth}:${outputHeight}:(ow-iw)/2:(oh-ih)/2:black`);

    // Add caption overlay
    const captionFilters = captionData.map((caption, index) => 
      `drawtext=text='${this.escapeText(caption.text)}':fontfile='${this.getFontPath(options.captionStyle.fontFamily)}':fontsize=${options.captionStyle.fontSize}:fontcolor=${options.captionStyle.color}:box=1:boxcolor=${options.captionStyle.backgroundColor || 'black@0.5'}:boxborderw=5:x=(w-text_w)/2:y=h-th-50:enable='between(t,${caption.startTime},${caption.endTime})'`
    );

    if (captionFilters.length > 0) {
      filters.push(...captionFilters);
    }

    return filters;
  }

  private buildAudioFilter(voiceoverPath?: string, originalAudioPath?: string, options?: FFmpegProcessingOptions): string | null {
    if (!voiceoverPath && !originalAudioPath) {
      return null;
    }

    const audioFilters: string[] = [];

    if (voiceoverPath && originalAudioPath) {
      // Mix voiceover and original audio
      audioFilters.push(`[1:a]volume=${options?.audioMixing.voiceoverVolume || 0.8}[voiceover];`);
      audioFilters.push(`[2:a]volume=${options?.audioMixing.originalAudioVolume || 0.3}[original];`);
      audioFilters.push(`[voiceover][original]amix=inputs=2:duration=first:dropout_transition=2[mixed]`);
      return audioFilters.join('');
    } else if (voiceoverPath) {
      // Only voiceover
      audioFilters.push(`volume=${options?.audioMixing.voiceoverVolume || 1.0}`);
      return audioFilters.join('');
    } else if (originalAudioPath) {
      // Only original audio
      audioFilters.push(`volume=${options?.audioMixing.originalAudioVolume || 1.0}`);
      return audioFilters.join('');
    }

    return null;
  }

  private getDefaultOptions(): FFmpegProcessingOptions {
    return {
      outputResolution: {
        width: 1080,
        height: 1920,
      },
      safeMargins: {
        top: 100,
        bottom: 100,
        left: 50,
        right: 50,
      },
      captionStyle: {
        fontFamily: 'Arial',
        fontSize: 48,
        color: 'white',
        backgroundColor: 'black@0.7',
        strokeColor: 'black',
        strokeWidth: 2,
        lineSpacing: 4,
      },
      audioMixing: {
        voiceoverVolume: 0.8,
        originalAudioVolume: 0.3,
        fadeInDuration: 0.5,
        fadeOutDuration: 0.5,
      },
      encoding: {
        codec: 'h264',
        bitrate: '2M',
        preset: 'medium',
        crf: 23,
        pixelFormat: 'yuv420p',
      },
    };
  }

  private escapeText(text: string): string {
    return text
      .replace(/:/g, '\\:')
      .replace(/'/g, "\\\\'")
      .replace(/"/g, '\\"')
      .replace(/\[/g, '\\[')
      .replace(/\]/g, '\\]')
      .replace(/\n/g, '\\n');
  }

  private getFontPath(fontFamily: string): string {
    // In production, you'd want to ensure fonts are available
    // For now, use a default font path
    const fontPaths: { [key: string]: string } = {
      'Arial': '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
      'Helvetica': '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    };

    return fontPaths[fontFamily] || fontPaths['Arial'];
  }

  async cleanupTempFiles(...files: string[]): Promise<void> {
    for (const file of files) {
      try {
        await fs.unlink(file);
      } catch (error) {
        console.warn(`Failed to cleanup temp file ${file}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
  }
}
