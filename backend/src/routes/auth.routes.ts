/**
 * =================================================================
 * BANKQUET - AUTH ROUTES
 * =================================================================
 * Authentication API endpoints.
 * =================================================================
 */

import { Router } from 'express';
import { authController } from '../controllers/index.js';
import { authenticate, requireMinRole } from '../middleware/auth.middleware.js';
import { validate, schemas } from '../middleware/validation.middleware.js';
import { authRateLimiter, passwordResetLimiter } from '../middleware/security.middleware.js';
import { USER_ROLES } from '../constants/index.js';
import { z } from 'zod';

const router = Router();

// Validation schemas - these validate req.body directly
const registerSchema = z.object({
  email: schemas.email,
  password: schemas.password,
  firstName: z.string().min(2).max(50),
  lastName: z.string().min(2).max(50),
  phone: schemas.phone,
});

const loginSchema = z.object({
  email: schemas.email,
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: schemas.password,
});

const forgotPasswordSchema = z.object({
  email: schemas.email,
});

const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Token is required'),
  newPassword: schemas.password,
});

const createAdminSchema = z.object({
  email: schemas.email,
  password: schemas.password,
  firstName: z.string().min(2).max(50),
  lastName: z.string().min(2).max(50),
  phone: schemas.phone,
  role: z.enum([USER_ROLES.ADMIN_1, USER_ROLES.ADMIN_2]),
  organizationId: schemas.objectId.optional(),
});

const updateProfileSchema = z.object({
  firstName: z.string().min(2).max(50).optional(),
  lastName: z.string().min(2).max(50).optional(),
  phone: schemas.phone.optional(),
  avatar: z.string().url().optional(),
  address: z.object({
    street: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    country: z.string().optional(),
    postalCode: z.string().optional(),
  }).optional(),
  preferences: z.object({
    emailNotifications: z.boolean().optional(),
    smsNotifications: z.boolean().optional(),
    pushNotifications: z.boolean().optional(),
    theme: z.enum(['light', 'dark', 'system']).optional(),
    language: z.string().optional(),
  }).optional(),
});

// Public routes (with rate limiting)
router.post(
  '/register',
  authRateLimiter,
  validate(registerSchema),
  authController.register.bind(authController)
);

router.post(
  '/login',
  authRateLimiter,
  validate(loginSchema),
  authController.login.bind(authController)
);

router.post(
  '/refresh',
  authRateLimiter,
  authController.refreshToken.bind(authController)
);

router.post(
  '/forgot-password',
  passwordResetLimiter,
  validate(forgotPasswordSchema),
  authController.forgotPassword.bind(authController)
);

router.post(
  '/reset-password',
  passwordResetLimiter,
  validate(resetPasswordSchema),
  authController.resetPassword.bind(authController)
);

// Protected routes
router.post(
  '/logout',
  authenticate,
  authController.logout.bind(authController)
);

router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  authController.changePassword.bind(authController)
);

router.get(
  '/me',
  authenticate,
  authController.getCurrentUser.bind(authController)
);

router.put(
  '/profile',
  authenticate,
  validate(updateProfileSchema),
  authController.updateProfile.bind(authController)
);

// Admin creation routes - role creation rules enforced in service layer
// Admin2 can create Admin1
// Admin3 can create Admin1, Admin2
// SuperAdmin can create Admin1, Admin2, Admin3
router.post(
  '/admin/create',
  authenticate,
  requireMinRole(USER_ROLES.ADMIN_2), // Minimum role that can create admins
  validate(createAdminSchema),
  authController.createAdmin.bind(authController)
);

// Get roles that current user can create
router.get(
  '/creatable-roles',
  authenticate,
  requireMinRole(USER_ROLES.ADMIN_2),
  authController.getCreatableRoles.bind(authController)
);

export default router;