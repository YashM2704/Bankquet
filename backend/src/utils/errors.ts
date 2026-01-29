/**
 * =================================================================
 * BANKQUET - CUSTOM ERROR CLASSES
 * =================================================================
 * Centralized error handling with consistent error structure.
 * All errors extend AppError for uniform handling.
 * =================================================================
 */

import { HTTP_STATUS, ERROR_CODES, ErrorCode } from '../constants/index.js';

/**
 * Base application error class
 * All custom errors should extend this class
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: ErrorCode;
  public readonly isOperational: boolean;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode: number = HTTP_STATUS.INTERNAL_SERVER_ERROR,
    errorCode: ErrorCode = ERROR_CODES.INTERNAL_ERROR,
    isOperational: boolean = true,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.isOperational = isOperational;
    this.details = details;

    // Maintains proper stack trace
    Error.captureStackTrace(this, this.constructor);
    Object.setPrototypeOf(this, AppError.prototype);
  }

  /**
   * Convert error to JSON response format
   */
  toJSON(): Record<string, unknown> {
    return {
      success: false,
      error: {
        code: this.errorCode,
        message: this.message,
        ...(this.details && { details: this.details }),
      },
    };
  }
}

/**
 * 400 Bad Request - Invalid input
 */
export class BadRequestError extends AppError {
  constructor(message: string = 'Bad request', details?: Record<string, unknown>) {
    super(message, HTTP_STATUS.BAD_REQUEST, ERROR_CODES.INVALID_INPUT, true, details);
  }
}

/**
 * 401 Unauthorized - Authentication required
 */
export class UnauthorizedError extends AppError {
  constructor(
    message: string = 'Authentication required',
    errorCode: ErrorCode = ERROR_CODES.UNAUTHORIZED
  ) {
    super(message, HTTP_STATUS.UNAUTHORIZED, errorCode, true);
  }
}

/**
 * 403 Forbidden - Access denied
 */
export class ForbiddenError extends AppError {
  constructor(
    message: string = 'Access denied',
    errorCode: ErrorCode = ERROR_CODES.FORBIDDEN
  ) {
    super(message, HTTP_STATUS.FORBIDDEN, errorCode, true);
  }
}

/**
 * 404 Not Found - Resource not found
 */
export class NotFoundError extends AppError {
  constructor(
    resource: string = 'Resource',
    errorCode: ErrorCode = ERROR_CODES.RESOURCE_NOT_FOUND
  ) {
    super(`${resource} not found`, HTTP_STATUS.NOT_FOUND, errorCode, true);
  }
}

/**
 * 409 Conflict - Resource conflict
 */
export class ConflictError extends AppError {
  constructor(
    message: string = 'Resource conflict',
    details?: Record<string, unknown>
  ) {
    super(message, HTTP_STATUS.CONFLICT, ERROR_CODES.RESOURCE_CONFLICT, true, details);
  }
}

/**
 * 422 Unprocessable Entity - Validation failed
 */
export class ValidationError extends AppError {
  constructor(message: string = 'Validation failed', details?: Record<string, unknown>) {
    super(message, HTTP_STATUS.UNPROCESSABLE_ENTITY, ERROR_CODES.VALIDATION_FAILED, true, details);
  }
}

/**
 * 429 Too Many Requests - Rate limit exceeded
 */
export class RateLimitError extends AppError {
  constructor(message: string = 'Too many requests, please try again later') {
    super(message, HTTP_STATUS.TOO_MANY_REQUESTS, ERROR_CODES.RATE_LIMIT_EXCEEDED, true);
  }
}

/**
 * Booking-specific errors
 */
export class BookingError extends AppError {
  constructor(
    message: string,
    errorCode: ErrorCode = ERROR_CODES.BOOKING_NOT_FOUND,
    details?: Record<string, unknown>
  ) {
    super(message, HTTP_STATUS.BAD_REQUEST, errorCode, true, details);
  }
}

/**
 * Invalid state transition error
 */
export class InvalidStateTransitionError extends BookingError {
  constructor(fromState: string, toState: string) {
    super(
      `Invalid state transition from ${fromState} to ${toState}`,
      ERROR_CODES.INVALID_STATE_TRANSITION,
      { fromState, toState }
    );
  }
}

/**
 * Hall not available error
 */
export class HallNotAvailableError extends BookingError {
  constructor(hallId: string, date: string, timeSlot: string) {
    super(
      `Hall is not available for the selected date and time`,
      ERROR_CODES.HALL_NOT_AVAILABLE,
      { hallId, date, timeSlot }
    );
  }
}

/**
 * Payment-specific errors
 */
export class PaymentError extends AppError {
  constructor(
    message: string,
    errorCode: ErrorCode = ERROR_CODES.PAYMENT_FAILED,
    details?: Record<string, unknown>
  ) {
    super(message, HTTP_STATUS.BAD_REQUEST, errorCode, true, details);
  }
}

/**
 * Token expired error
 */
export class TokenExpiredError extends UnauthorizedError {
  constructor(tokenType: 'access' | 'refresh' = 'access') {
    super(
      `${tokenType === 'access' ? 'Access' : 'Refresh'} token has expired`,
      tokenType === 'access' ? ERROR_CODES.TOKEN_EXPIRED : ERROR_CODES.REFRESH_TOKEN_EXPIRED
    );
  }
}

/**
 * Token invalid error
 */
export class TokenInvalidError extends UnauthorizedError {
  constructor() {
    super('Invalid token', ERROR_CODES.TOKEN_INVALID);
  }
}

/**
 * Database error wrapper
 */
export class DatabaseError extends AppError {
  constructor(message: string = 'Database operation failed') {
    super(message, HTTP_STATUS.INTERNAL_SERVER_ERROR, ERROR_CODES.DATABASE_ERROR, false);
  }
}

export default {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
  RateLimitError,
  BookingError,
  InvalidStateTransitionError,
  HallNotAvailableError,
  PaymentError,
  TokenExpiredError,
  TokenInvalidError,
  DatabaseError,
};
