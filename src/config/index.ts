import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const configSchema = z.object({
  PORT: z.string().transform(Number).default('3000'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.string().default('info'),
  
  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  
  // Redis
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
  
  // Mux API
  MUX_TOKEN_ID: z.string().min(1, 'MUX_TOKEN_ID is required'),
  MUX_TOKEN_SECRET: z.string().min(1, 'MUX_TOKEN_SECRET is required'),
  
  // Deepgram API
  DEEPGRAM_API_KEY: z.string().min(1, 'DEEPGRAM_API_KEY is required'),
  
  // AssemblyAI API
  ASSEMBLYAI_API_KEY: z.string().min(1, 'ASSEMBLYAI_API_KEY is required'),
  
  // Webhook secrets
  MUX_WEBHOOK_SECRET: z.string().optional(),
  DEEPGRAM_WEBHOOK_SECRET: z.string().optional(),
  ASSEMBLYAI_WEBHOOK_SECRET: z.string().optional(),
});

export const config = configSchema.parse(process.env);

export default config;
