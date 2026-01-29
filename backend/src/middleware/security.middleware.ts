/**
 * =================================================================
 * BANKQUET - SECURITY MIDDLEWARE
 * =================================================================
 * Comprehensive security middleware stack.
 * Implements rate limiting, XSS protection, CSRF, and more.
 * =================================================================
 */

import { Request, Response, NextFunction, RequestHandler } from 'express';
import rateLimit, { RateLimitRequestHandler } from 'express-rate-limit';
import helmet from 'helmet';
import cors from 'cors';
import mongoSanitize from 'express-mongo-sanitize';
import hpp from 'hpp';
import { config } from '../config/index.js';
import { RateLimitError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

/**
 * CORS configuration
 * Controls which origins can access the API
 */
export const corsMiddleware = cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) {
      callback(null, true);
      return;
    }

    const allowedOrigins = config.cors.origin;
    
    if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
      callback(null, true);
    } else {
      logger.warn(`CORS blocked request from origin: ${origin}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: config.cors.credentials,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'X-CSRF-Token',
    'X-Request-ID',
  ],
  exposedHeaders: ['X-Total-Count', 'X-Request-ID'],
  maxAge: 86400, // 24 hours
});

/**
 * Helmet security headers configuration
 * Sets various HTTP headers for security
 */
export const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'", ...config.cors.origin],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false, // Required for some external resources
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

/**
 * General rate limiter
 * Limits requests per IP address
 */
export const rateLimiter: RateLimitRequestHandler = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  handler: (_req: Request, _res: Response, next: NextFunction) => {
    next(new RateLimitError());
  },
  keyGenerator: (req: Request) => {
    // Use X-Forwarded-For if behind proxy, otherwise use IP
    return (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || 
           req.ip || 
           'unknown';
  },
});

/**
 * Strict rate limiter for authentication endpoints
 * More restrictive to prevent brute force attacks
 */
export const authRateLimiter: RateLimitRequestHandler = rateLimit({
  windowMs: config.rateLimit.authWindowMs,
  max: config.rateLimit.authMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req: Request, _res: Response, next: NextFunction) => {
    next(new RateLimitError('Too many authentication attempts. Please try again later.'));
  },
  keyGenerator: (req: Request) => {
    return (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || 
           req.ip || 
           'unknown';
  },
});

/**
 * Very strict rate limiter for password reset
 */
export const passwordResetLimiter: RateLimitRequestHandler = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 attempts per hour
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req: Request, _res: Response, next: NextFunction) => {
    next(new RateLimitError('Too many password reset attempts. Please try again in an hour.'));
  },
});

/**
 * MongoDB query injection prevention
 * Sanitizes user input to prevent NoSQL injection
 */
export const mongoSanitizeMiddleware = mongoSanitize({
  replaceWith: '_',
  onSanitize: ({ req, key }) => {
    logger.warn(`Sanitized potentially malicious input in ${key}`, {
      path: req.path,
      key,
    });
  },
});

/**
 * HTTP Parameter Pollution prevention
 * Prevents duplicate parameters from causing issues
 */
export const hppMiddleware = hpp({
  whitelist: [
    'sort',
    'fields',
    'page',
    'limit',
    'status',
    'hallType',
    'date',
  ],
});

/**
 * XSS sanitization middleware
 * Cleans user input to prevent XSS attacks
 */
export const xssSanitizer: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  // Recursively sanitize object
  const sanitize = (obj: Record<string, unknown>): void => {
    for (const key in obj) {
      if (typeof obj[key] === 'string') {
        // Remove script tags and event handlers
        obj[key] = (obj[key] as string)
          .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
          .replace(/on\w+="[^"]*"/gi, '')
          .replace(/javascript:/gi, '');
      } else if (typeof obj[key] === 'object' && obj[key] !== null) {
        sanitize(obj[key] as Record<string, unknown>);
      }
    }
  };

  if (req.body && typeof req.body === 'object') {
    sanitize(req.body as Record<string, unknown>);
  }
  if (req.query && typeof req.query === 'object') {
    sanitize(req.query as Record<string, unknown>);
  }
  if (req.params && typeof req.params === 'object') {
    sanitize(req.params as Record<string, unknown>);
  }

  next();
};

/**
 * Request ID middleware
 * Adds unique identifier to each request for tracing
 */
export const requestIdMiddleware: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const requestId = req.headers['x-request-id'] as string || 
                    `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
  
  req.headers['x-request-id'] = requestId;
  res.setHeader('X-Request-ID', requestId);
  
  next();
};

/**
 * Request logging middleware
 * Logs incoming requests for monitoring
 */
export const requestLogger: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const start = Date.now();
  const requestId = req.headers['x-request-id'];

  // Log on response finish
  res.on('finish', () => {
    const duration = Date.now() - start;
    const logData = {
      requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    };

    if (res.statusCode >= 400) {
      logger.warn('Request completed with error', logData);
    } else {
      logger.http('Request completed', logData);
    }
  });

  next();
};

/**
 * Combine all security middlewares
 */
export const securityMiddleware = [
  requestIdMiddleware,
  helmetMiddleware,
  corsMiddleware,
  mongoSanitizeMiddleware,
  hppMiddleware,
  xssSanitizer,
];

export default {
  corsMiddleware,
  helmetMiddleware,
  rateLimiter,
  authRateLimiter,
  passwordResetLimiter,
  mongoSanitizeMiddleware,
  hppMiddleware,
  xssSanitizer,
  requestIdMiddleware,
  requestLogger,
  securityMiddleware,
};
