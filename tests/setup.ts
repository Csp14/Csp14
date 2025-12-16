import dotenv from 'dotenv';
import { beforeAll, afterAll } from '@jest/globals';

// Load test environment variables
dotenv.config({ path: '.env.test' });

// Set test environment
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://user:password@localhost:5432/transcription_db_test';
process.env.REDIS_URL = 'redis://localhost:6379/1';

// Mock external services
jest.mock('@mux/mux-node', () => ({
  Mux: jest.fn().mockImplementation(() => ({
    Video: {
      Assets: {
        create: jest.fn(),
        get: jest.fn(),
        del: jest.fn(),
      },
      Uploads: {
        create: jest.fn(),
      },
    },
  })),
}));

global.fetch = jest.fn();

// Suppress console logs during tests unless in verbose mode
const originalConsoleLog = console.log;
beforeAll(() => {
  if (process.env.VERBOSE_TESTS !== 'true') {
    console.log = jest.fn();
  }
});

afterAll(() => {
  console.log = originalConsoleLog;
});
