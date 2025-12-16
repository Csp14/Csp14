declare module 'elevenlabs-node' {
  export class ElevenLabsClient {
    constructor(options: { apiKey: string });
    generate(options: {
      voice: string;
      text: string;
      model_id?: string;
      voice_settings?: {
        stability?: number;
        similarity_boost?: number;
      };
    }): Promise<any>;
    getVoices(): Promise<{ voices: any[] }>;
  }
}
