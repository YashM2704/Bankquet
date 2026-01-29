/**
 * =================================================================
 * BANKQUET - MIDDLEWARE INDEX
 * =================================================================
 * Central export for all middleware modules.
 * =================================================================
 */

export {
  authenticate,
  optionalAuth,
  authorize,
  requirePermissions,
  requireMinRole,
  requireOwnership,
  adminOnly,
  topAdminOnly,
  customerOnly,
} from './auth.middleware.js';

export {
  notFoundHandler,
  errorHandler,
  asyncHandler,
} from './error.middleware.js';

export {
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
} from './security.middleware.js';

export {
  validate,
  validateAll,
  objectIdSchema,
  paginationSchema,
  dateRangeSchema,
  emailSchema,
  passwordSchema,
  phoneSchema,
  idParamSchema,
} from './validation.middleware.js';
