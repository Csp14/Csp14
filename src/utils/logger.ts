import pino from 'pino';
import config from '../config';

const loggerConfig = {
  level: config.LOG_LEVEL,
  formatters: {
    level: (label: string) => {
      return { level: label };
    },
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: ['req.headers.authorization', 'password', 'token', 'secret'],
    censor: '[REDACTED]',
  },
};

// Create logger instance
export const logger = pino(loggerConfig);

// Add custom methods for structured logging
export const createJobLogger = (jobId: string) => {
  return logger.child({ jobId, component: 'job-processor' });
};

export const createUploadLogger = (jobId: string) => {
  return logger.child({ jobId, component: 'upload-handler' });
};

export const createTranscriptionLogger = (jobId: string, provider: string) => {
  return logger.child({ jobId, provider, component: 'transcription' });
};

export const createWebhookLogger = (provider: string) => {
  return logger.child({ provider, component: 'webhook' });
};

export default logger;
