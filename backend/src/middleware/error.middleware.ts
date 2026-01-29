/**
 * =================================================================
 * BANKQUET - ERROR HANDLER MIDDLEWARE
 * =================================================================
 * Centralized error handling for all routes.
 * Transforms errors into consistent API responses.
 * =================================================================
 */

import { Request, Response, NextFunction, ErrorRequestHandler } from 'express';
import mongoose from 'mongoose';
import { AppError } from '../utils/errors.js';
import { HTTP_STATUS, ERROR_CODES } from '../constants/index.js';
import { logger } from '../utils/logger.js';
import { config } from '../config/index.js';
import { ApiResponse } from '../types/index.js';

/**
 * Handle Mongoose validation errors
 */
const handleMongooseValidationError = (
  error: mongoose.Error.ValidationError
): AppError => {
  const messages = Object.values(error.errors).map((e) => e.message);
  return new AppError(
    `Validation failed: ${messages.join(', ')}`,
    HTTP_STATUS.UNPROCESSABLE_ENTITY,
    ERROR_CODES.VALIDATION_FAILED,
    true,
    { fields: Object.keys(error.errors) }
  );
};

/**
 * Handle Mongoose duplicate key errors
 */
const handleMongoDuplicateKeyError = (error: Error & { keyValue?: Record<string, unknown> }): AppError => {
  const field = error.keyValue ? Object.keys(error.keyValue)[0] : 'field';
  return new AppError(
    `${field} already exists`,
    HTTP_STATUS.CONFLICT,
    ERROR_CODES.RESOURCE_ALREADY_EXISTS,
    true,
    { field }
  );
};

/**
 * Handle Mongoose cast errors (invalid ObjectId, etc.)
 */
const handleMongoCastError = (error: mongoose.Error.CastError): AppError => {
  return new AppError(
    `Invalid ${error.path}: ${error.value}`,
    HTTP_STATUS.BAD_REQUEST,
    ERROR_CODES.INVALID_INPUT,
    true,
    { field: error.path, value: error.value }
  );
};

/**
 * 404 Not Found handler for undefined routes
 */
export const notFoundHandler = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  const error = new AppError(
    `Route ${req.originalUrl} not found`,
    HTTP_STATUS.NOT_FOUND,
    ERROR_CODES.RESOURCE_NOT_FOUND,
    true
  );
  next(error);
};

/**
 * Global error handler middleware
 * Must be the last middleware in the chain
 */
export const errorHandler: ErrorRequestHandler = (
  error: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let appError: AppError;

  // Convert known error types to AppError
  if (error instanceof AppError) {
    appError = error;
  } else if (error instanceof mongoose.Error.ValidationError) {
    appError = handleMongooseValidationError(error);
  } else if ((error as Error & { code?: number }).code === 11000) {
    appError = handleMongoDuplicateKeyError(error as Error & { keyValue?: Record<string, unknown> });
  } else if (error instanceof mongoose.Error.CastError) {
    appError = handleMongoCastError(error);
  } else {
    // Unknown error - log full details but return generic message
    logger.error('Unhandled error:', {
      message: error.message,
      stack: error.stack,
      path: req.path,
      method: req.method,
    });

    appError = new AppError(
      config.app.isProduction ? 'An unexpected error occurred' : error.message,
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
      ERROR_CODES.INTERNAL_ERROR,
      false
    );
  }

  // Log operational errors at warn level, programming errors at error level
  if (appError.isOperational) {
    logger.warn('Operational error:', {
      code: appError.errorCode,
      message: appError.message,
      path: req.path,
      method: req.method,
    });
  } else {
    logger.error('Programming error:', {
      code: appError.errorCode,
      message: appError.message,
      stack: error.stack,
      path: req.path,
      method: req.method,
    });
  }

  // Build response
  const response: ApiResponse = {
    success: false,
    error: {
      code: appError.errorCode,
      message: appError.message,
      ...(appError.details && { details: appError.details }),
    },
    meta: {
      timestamp: new Date().toISOString(),
      path: req.path,
      method: req.method,
    },
  };

  // Include stack trace in development
  if (config.app.isDevelopment && error.stack) {
    (response.meta as Record<string, unknown>)['stack'] = error.stack.split('\n');
  }

  res.status(appError.statusCode).json(response);
};

/**
 * Async handler wrapper to catch async errors
 * Eliminates need for try-catch in every route handler
 * 
 * @example
 * router.get('/users', asyncHandler(async (req, res) => {
 *   const users = await User.find();
 *   res.json(users);
 * }));
 */
export const asyncHandler = <T>(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<T>
) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

export default {
  notFoundHandler,
  errorHandler,
  asyncHandler,
};
