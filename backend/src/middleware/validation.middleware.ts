/**
 * =================================================================
 * BANKQUET - VALIDATION MIDDLEWARE
 * =================================================================
 * Request validation using Zod schemas.
 * Provides type-safe validation for all API endpoints.
 * =================================================================
 */

import { Request, Response, NextFunction, RequestHandler } from 'express';
import { z, ZodSchema, ZodError } from 'zod';
import { ValidationError } from '../utils/errors.js';

/**
 * Validation target - which part of request to validate
 */
type ValidationTarget = 'body' | 'query' | 'params';

/**
 * Validation middleware factory
 * Creates middleware that validates request data against Zod schema
 * 
 * @param schema - Zod schema to validate against
 * @param target - Part of request to validate (body, query, params)
 * @returns Express middleware function
 * 
 * @example
 * const createUserSchema = z.object({
 *   email: z.string().email(),
 *   password: z.string().min(8),
 * });
 * 
 * router.post('/users', validate(createUserSchema, 'body'), createUser);
 */
export const validate = <T extends ZodSchema>(
  schema: T,
  target: ValidationTarget = 'body'
): RequestHandler => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const data = req[target];
      const validated = schema.parse(data);
      
      // Replace with validated (and potentially transformed) data
      req[target] = validated;
      
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const formattedErrors = error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message,
          code: err.code,
        }));

        next(
          new ValidationError('Validation failed', {
            errors: formattedErrors,
          })
        );
        return;
      }
      next(error);
    }
  };
};

/**
 * Multiple target validation middleware
 * Validates body, query, and params in one middleware
 * 
 * @param schemas - Object containing schemas for each target
 * @returns Express middleware function
 */
export const validateAll = (schemas: {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}): RequestHandler => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const errors: Array<{ target: string; field: string; message: string }> = [];

      for (const [target, schema] of Object.entries(schemas)) {
        if (schema) {
          try {
            const data = req[target as ValidationTarget];
            const validated = schema.parse(data);
            req[target as ValidationTarget] = validated;
          } catch (error) {
            if (error instanceof ZodError) {
              error.errors.forEach((err) => {
                errors.push({
                  target,
                  field: err.path.join('.'),
                  message: err.message,
                });
              });
            }
          }
        }
      }

      if (errors.length > 0) {
        next(new ValidationError('Validation failed', { errors }));
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

// ============================================================
// COMMON VALIDATION SCHEMAS
// ============================================================

/**
 * MongoDB ObjectId validation
 */
export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

/**
 * Pagination query parameters
 */
export const paginationSchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 10))
    .pipe(z.number().min(1).max(100)),
  sort: z.string().optional(),
  order: z.enum(['asc', 'desc']).optional().default('desc'),
});

/**
 * Date range filter
 */
export const dateRangeSchema = z.object({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
}).refine(
  (data) => {
    if (data.startDate && data.endDate) {
      return new Date(data.startDate) <= new Date(data.endDate);
    }
    return true;
  },
  { message: 'Start date must be before or equal to end date' }
);

/**
 * Email validation
 */
export const emailSchema = z
  .string()
  .email('Invalid email address')
  .toLowerCase()
  .trim();

/**
 * Password validation with strength requirements
 */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(100, 'Password too long')
  .regex(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/,
    'Password must contain uppercase, lowercase, number, and special character'
  );

/**
 * Phone number validation (flexible format)
 */
export const phoneSchema = z
  .string()
  .regex(/^(\+91)?[0-9]{10}$/, 'Phone number must be 10 digits (optionally with +91 prefix)');

/**
 * ID params validation
 */
export const idParamSchema = z.object({
  id: objectIdSchema,
});

/**
 * Common schema collection for use in routes
 */
export const schemas = {
  email: emailSchema,
  password: passwordSchema,
  phone: phoneSchema,
  objectId: objectIdSchema,
  pagination: paginationSchema,
  dateRange: dateRangeSchema,
  idParam: idParamSchema,
};

export default {
  validate,
  validateAll,
  schemas,
  objectIdSchema,
  paginationSchema,
  dateRangeSchema,
  emailSchema,
  passwordSchema,
  phoneSchema,
  idParamSchema,
};
