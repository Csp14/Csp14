import { Router } from 'express';
import { z } from 'zod';

import type { JobsRepository } from '../repositories/jobsRepository';
import type { UploadsRepository } from '../repositories/uploadsRepository';
import type { ProcessingQueue } from '../queues/processingQueue';
import { validate } from '../middleware/validate';

const initiateUploadBodySchema = z.object({
  userId: z.string().uuid().optional(),
  filename: z.string().min(1),
  contentType: z.string().min(1),
});

export const createUploadsRouter = (deps: {
  uploadsRepo: UploadsRepository;
  jobsRepo: JobsRepository;
  queue: ProcessingQueue;
}): Router => {
  const router = Router();

  router.post(
    '/initiate',
    validate({ body: initiateUploadBodySchema }),
    async (req, res, next) => {
      try {
        const { userId, filename, contentType } = req.body as z.infer<
          typeof initiateUploadBodySchema
        >;

        const upload = await deps.uploadsRepo.createInitiated({
          userId: userId ?? null,
          originalFilename: filename,
          contentType,
        });

        const job = await deps.jobsRepo.createForUpload({ uploadId: upload.id });

        await deps.queue.enqueue({ jobId: job.id, uploadId: upload.id });

        return res.status(201).json({
          upload,
          job,
          uploadUrl: null,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
};
