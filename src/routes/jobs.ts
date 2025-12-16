import { Router } from 'express';
import { z } from 'zod';

import type { JobsRepository } from '../repositories/jobsRepository';
import { AppError } from '../middleware/errors';
import { validate } from '../middleware/validate';

const jobParamsSchema = z.object({
  id: z.string().uuid(),
});

export const createJobsRouter = (deps: { jobsRepo: JobsRepository }): Router => {
  const router = Router();

  router.get(
    '/:id',
    validate({ params: jobParamsSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof jobParamsSchema>;
        const job = await deps.jobsRepo.findById(id);
        if (!job) throw new AppError('Job not found', 404);
        return res.json({ job });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
};
