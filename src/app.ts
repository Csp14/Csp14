import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import path from 'path';
import config from './config';
import { logger } from './utils/logger';
import uploadRoutes from './routes/uploadRoutes';
import webhookRoutes from './routes/webhookRoutes';

export class App {
  public express: express.Application;

  constructor() {
    this.express = express();
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  public getApp() {
    return this.express;
  }

  private setupMiddleware() {
    // Security and logging
    this.express.use(helmet());
    this.express.use(
      pinoHttp({
        logger,
        autoLogging: true,
        serializers: {
          req(req) {
            return {
              method: req.method,
              url: req.url,
              headers: req.headers,
              remoteAddress: req.socket.remoteAddress,
            };
          },
          res(res) {
            return {
              statusCode: res.statusCode,
            };
          },
        },
      })
    );

    // CORS
    this.express.use(
      cors({
        origin: process.env.NODE_ENV === 'production' 
          ? ['https://yourdomain.com'] 
          : ['http://localhost:3000', 'http://localhost:3001'],
        credentials: true,
      })
    );

    // Rate limiting
    const limiter = rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: process.env.NODE_ENV === 'production' ? 100 : 1000, // limit each IP
      message: {
        success: false,
        error: 'Too many requests from this IP, please try again later.',
      },
    });
    this.express.use('/api/', limiter);

    // Body parsing
    this.express.use(express.json({ limit: '10mb' }));
    this.express.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Serve static audio files
    const audioPath = path.resolve(config.STORAGE_PATH);
    this.express.use('/audio', express.static(audioPath));
    logger.info('Serving static audio files from', { audioPath });
  }

  private setupRoutes() {
    // Health check
    this.express.get('/health', (req, res) => {
      res.json({
        success: true,
        message: 'Transcription Pipeline API is running',
        timestamp: new Date().toISOString(),
        environment: config.NODE_ENV,
      });
    });

    // API routes
    this.express.use('/api', uploadRoutes);
    this.express.use('/webhooks', webhookRoutes);

    // 404 handler
    this.express.use('*', (req, res) => {
      res.status(404).json({
        success: false,
        error: `Route ${req.method} ${req.originalUrl} not found`,
      });
    });
  }

  private setupErrorHandling() {
    // Global error handler
    this.express.use(
      (
        error: any,
        req: express.Request,
        res: express.Response,
        next: express.NextFunction
      ) => {
        logger.error('Unhandled error', {
          error: error.message,
          stack: error.stack,
          url: req.url,
          method: req.method,
          ip: req.ip,
        });

        // Don't leak error details in production
        res.status(error.status || 500).json({
          success: false,
          error: process.env.NODE_ENV === 'production' 
            ? 'Internal server error' 
            : error.message,
          ...(process.env.NODE_ENV !== 'production' && { stack: error.stack }),
        });
      }
    );
  }

  public listen() {
    const port = config.PORT;
    return this.express.listen(port, () => {
      logger.info(`Server started on port ${port}`, {
        environment: config.NODE_ENV,
        nodeEnv: process.env.NODE_ENV,
      });
    });
  }
}

export default App;
