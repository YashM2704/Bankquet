/**
 * =================================================================
 * BANKQUET - SERVER ENTRY POINT
 * =================================================================
 * Main application entry point.
 * Initializes Express server, middleware, routes, and Socket.IO.
 * =================================================================
 */

import 'dotenv/config';
import express, { Application, Request, Response } from 'express';
import { createServer } from 'http';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import mongoSanitize from 'express-mongo-sanitize';

import { config } from './config/index.js';
import { connectDatabase, checkDatabaseHealth } from './config/database.js';
import { logger } from './utils/logger.js';
import routes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import {
  corsMiddleware,
  helmetMiddleware,
  rateLimiter,
  xssSanitizer,
} from './middleware/security.middleware.js';
import { initializeSocket, setSocketIO } from './socket/index.js';

/**
 * Application class
 */
class BankquetServer {
  public app: Application;
  private httpServer: ReturnType<typeof createServer>;
  private isShuttingDown = false;

  constructor() {
    this.app = express();
    this.httpServer = createServer(this.app);
  }

  /**
   * Initialize all middleware
   */
  private initializeMiddleware(): void {
    // Trust proxy (for rate limiting behind reverse proxy)
    this.app.set('trust proxy', 1);

    // Security middleware
    this.app.use(helmetMiddleware);
    this.app.use(corsMiddleware);
    this.app.use(rateLimiter);
    this.app.use(mongoSanitize());
    this.app.use(xssSanitizer);

    // Body parsers
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Cookie parser
    this.app.use(cookieParser());

    // Compression
    this.app.use(compression());

    // Request logging
    this.app.use((req: Request, res: Response, next) => {
      const start = Date.now();
      
      res.on('finish', () => {
        const duration = Date.now() - start;
        logger.http(`${req.method} ${req.originalUrl}`, {
          method: req.method,
          url: req.originalUrl,
          status: res.statusCode,
          duration: `${duration}ms`,
          ip: req.ip,
          userAgent: req.get('User-Agent'),
        });
      });

      next();
    });
  }

  /**
   * Initialize routes
   */
  private initializeRoutes(): void {
    // API routes
    this.app.use('/api/v1', routes);

    // Root endpoint
    this.app.get('/', (req: Request, res: Response) => {
      res.json({
        name: 'Bankquet API',
        version: '1.0.0',
        description: 'Enterprise-grade Banquet Hall Booking System',
        documentation: '/api/v1/docs',
        health: '/api/v1/health',
      });
    });

    // 404 handler
    this.app.use(notFoundHandler);

    // Global error handler
    this.app.use(errorHandler);
  }

  /**
   * Initialize Socket.IO
   */
  private initializeSocket(): void {
    const io = initializeSocket(this.httpServer);
    setSocketIO(io);
  }

  /**
   * Connect to database
   */
  private async connectDatabase(): Promise<void> {
    await connectDatabase();
  }

  /**
   * Setup graceful shutdown
   */
  private setupGracefulShutdown(): void {
    const shutdown = async (signal: string) => {
      if (this.isShuttingDown) return;
      this.isShuttingDown = true;

      logger.info(`Received ${signal}. Starting graceful shutdown...`);

      // Stop accepting new connections
      this.httpServer.close(async () => {
        logger.info('HTTP server closed');

        try {
          // Close database connection
          const mongoose = await import('mongoose');
          await mongoose.default.connection.close();
          logger.info('Database connection closed');

          process.exit(0);
        } catch (error) {
          logger.error('Error during shutdown', error);
          process.exit(1);
        }
      });

      // Force shutdown after 30 seconds
      setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
      }, 30000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      shutdown('uncaughtException');
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', { promise, reason });
      shutdown('unhandledRejection');
    });
  }

  /**
   * Start the server
   */
  public async start(): Promise<void> {
    try {
      // Initialize
      this.initializeMiddleware();
      this.initializeRoutes();
      this.initializeSocket();
      this.setupGracefulShutdown();

      // Connect to database
      await this.connectDatabase();

      // Start listening
      this.httpServer.listen(config.app.port, () => {
        logger.info('='.repeat(60));
        logger.info('BANKQUET SERVER STARTED');
        logger.info('='.repeat(60));
        logger.info(`Environment: ${config.app.nodeEnv}`);
        logger.info(`Port: ${config.app.port}`);
        logger.info(`API URL: http://localhost:${config.app.port}/api/v1`);
        logger.info(`Health Check: http://localhost:${config.app.port}/api/v1/health`);
        logger.info('='.repeat(60));
      });
    } catch (error) {
      logger.error('Failed to start server:', error);
      process.exit(1);
    }
  }
}

// Create and start server
const server = new BankquetServer();
server.start();

export default server;
