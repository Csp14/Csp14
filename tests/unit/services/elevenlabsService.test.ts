import { ElevenLabsService } from '../../../src/services/elevenlabs';

// Mock the ElevenLabs module
jest.mock('elevenlabs-node');
jest.mock('fs');

describe('ElevenLabsService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('chunkText', () => {
    it('should return single chunk for short text', () => {
      const text = 'This is a short text.';
      const chunks = ElevenLabsService.chunkText(text);
      
      expect(chunks).toHaveLength(1);
      expect(chunks[0]).toBe(text);
    });

    it('should split long text into multiple chunks', () => {
      const longText = 'A'.repeat(6000); // Longer than default limit
      const chunks = ElevenLabsService.chunkText(longText);
      
      expect(chunks.length).toBeGreaterThan(1);
      chunks.forEach(chunk => {
        expect(chunk.length).toBeLessThanOrEqual(5000);
      });
    });

    it('should split text at sentence boundaries when possible', () => {
      const sentences = Array(10).fill('This is a sentence with some words. ').join('');
      const text = sentences.repeat(20); // Create long text with clear sentence boundaries
      const chunks = ElevenLabsService.chunkText(text, 200);
      
      expect(chunks.length).toBeGreaterThan(1);
      // Each chunk should end with a sentence terminator or be at the end
      chunks.slice(0, -1).forEach(chunk => {
        const lastChar = chunk.trim().slice(-1);
        expect(['.', '!', '?']).toContain(lastChar);
      });
    });

    it('should handle custom max length', () => {
      const text = 'A'.repeat(300);
      const maxLength = 100;
      const chunks = ElevenLabsService.chunkText(text, maxLength);
      
      chunks.forEach(chunk => {
        expect(chunk.length).toBeLessThanOrEqual(maxLength);
      });
    });
  });

  describe('generateSpeech', () => {
    it('should have generateSpeech method', () => {
      expect(ElevenLabsService.generateSpeech).toBeDefined();
      expect(typeof ElevenLabsService.generateSpeech).toBe('function');
    });
  });

  describe('generateSpeechChunked', () => {
    it('should have generateSpeechChunked method', () => {
      expect(ElevenLabsService.generateSpeechChunked).toBeDefined();
      expect(typeof ElevenLabsService.generateSpeechChunked).toBe('function');
    });
  });

  describe('getVoices', () => {
    it('should have getVoices method', () => {
      expect(ElevenLabsService.getVoices).toBeDefined();
      expect(typeof ElevenLabsService.getVoices).toBe('function');
    });
  });
});
