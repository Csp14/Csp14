import { Router } from 'express';
import { z } from 'zod';
import { 
  uploadFile, 
  handleFileUpload, 
  getJobStatus, 
  getAllJobs 
} from '../controllers/uploadController';
import { validateBody, validateParams, validateQuery } from '../middleware/validation';

const router = Router();

// Validation schemas
const jobStatusParamsSchema = z.object({
  jobId: z.string().uuid(),
});

const jobsQuerySchema = z.object({
  status: z.enum(['PENDING', 'UPLOADING', 'UPLOADED', 'PROCESSING', 'COMPLETED', 'FAILED', 'RETRYING']).optional(),
  limit: z.string().transform(Number).default('20'),
  offset: z.string().transform(Number).default('0'),
});

// Routes
router.post('/upload', uploadFile, handleFileUpload);

router.get('/jobs', validateQuery(jobsQuerySchema), getAllJobs);

router.get('/jobs/:jobId', validateParams(jobStatusParamsSchema), getJobStatus);

export default router;
