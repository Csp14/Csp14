import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';

export const validateBody = (schema: ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof Error && 'issues' in error) {
        return res.status(400).json({
          success: false,
          error: 'Validation failed',
          details: (error as any).issues,
        });
      }
      return res.status(400).json({
        success: false,
        error: 'Invalid request data',
      });
    }
  };
};

export const validateParams = (schema: ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.params = schema.parse(req.params);
      next();
    } catch (error) {
      if (error instanceof Error && 'issues' in error) {
        return res.status(400).json({
          success: false,
          error: 'Parameter validation failed',
          details: (error as any).issues,
        });
      }
      return res.status(400).json({
        success: false,
        error: 'Invalid parameters',
      });
    }
  };
};

export const validateQuery = (schema: ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.query = schema.parse(req.query);
      next();
    } catch (error) {
      if (error instanceof Error && 'issues' in error) {
        return res.status(400).json({
          success: false,
          error: 'Query validation failed',
          details: (error as any).issues,
        });
      }
      return res.status(400).json({
        success: false,
        error: 'Invalid query parameters',
      });
    }
  };
};
