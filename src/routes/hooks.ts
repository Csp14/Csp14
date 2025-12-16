import { Router } from 'express';
import { z } from 'zod';

import type { JobsRepository } from '../repositories/jobsRepository';
import { AppError } from '../middleware/errors';
import { validate } from '../middleware/validate';

const callbackBodySchema = z.object({
  jobId: z.string().uuid(),
  status: z.enum(['PROCESSING', 'COMPLETED', 'FAILED']),
  outputUri: z.string().min(1).optional(),
  errorMessage: z.string().min(1).optional(),
});

export const createHooksRouter = (deps: { jobsRepo: JobsRepository }): Router => {
  const router = Router();

  router.post(
    '/processing-callback',
    validate({ body: callbackBodySchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof callbackBodySchema>;
        const existing = await deps.jobsRepo.findById(body.jobId);
        if (!existing) throw new AppError('Job not found', 404);

        const patch = {
          status: body.status,
          outputUri: body.outputUri,
          errorMessage: body.errorMessage,
          startedAt: body.status === 'PROCESSING' ? new Date() : undefined,
          completedAt:
            body.status === 'COMPLETED' || body.status === 'FAILED'
              ? new Date()
              : undefined,
        };

        const job = await deps.jobsRepo.update(body.jobId, patch);

        return res.json({ job });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
};
