/**
 * =================================================================
 * BANKQUET - AUTH CONTROLLER
 * =================================================================
 * HTTP request handlers for authentication endpoints.
 * Handles registration, login, token refresh, and password management.
 * =================================================================
 */

import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/index.js';
import { HTTP_STATUS, USER_ROLES } from '../constants/index.js';
import { logger } from '../utils/logger.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';

/**
 * Auth Controller Class
 */
export class AuthController {
  /**
   * POST /api/auth/register
   * Register a new customer account
   */
  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password, firstName, lastName, phone } = req.body;

      const result = await authService.register({
        email,
        password,
        firstName,
        lastName,
        phone,
        ip: req.ip || req.socket.remoteAddress,
        userAgent: req.get('User-Agent'),
      });

      res.status(HTTP_STATUS.CREATED).json({
        success: true,
        message: 'Registration successful. Please verify your email.',
        data: {
          user: {
            id: result.user._id,
            email: result.user.email,
            firstName: result.user.firstName,
            lastName: result.user.lastName,
            role: result.user.role,
          },
          tokens: result.tokens,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/auth/login
   * Authenticate user and return tokens
   */
  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password } = req.body;

      const result = await authService.login({
        email,
        password,
        ip: req.ip || req.socket.remoteAddress,
        userAgent: req.get('User-Agent'),
      });

      // Set refresh token in HTTP-only cookie
      res.cookie('refreshToken', result.tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Login successful',
        data: {
          user: {
            id: result.user.id,
            email: result.user.email,
            firstName: result.user.firstName,
            lastName: result.user.lastName,
            role: result.user.role,
            permissions: result.user.permissions,
          },
          tokens: {
            accessToken: result.tokens.accessToken,
            expiresIn: result.tokens.expiresIn,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/auth/refresh
   * Refresh access token using refresh token
   */
  async refreshToken(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // Get refresh token from cookie or body
      const refreshToken = req.cookies.refreshToken || req.body.refreshToken;

      if (!refreshToken) {
        res.status(HTTP_STATUS.UNAUTHORIZED).json({
          success: false,
          message: 'Refresh token not provided',
        });
        return;
      }

      const tokens = await authService.refreshTokens(refreshToken);

      // Update refresh token cookie
      res.cookie('refreshToken', tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Token refreshed successfully',
        data: {
          accessToken: tokens.accessToken,
          expiresIn: tokens.expiresIn,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/auth/logout
   * Logout user and invalidate tokens
   */
  async logout(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user?.id;
      const refreshToken = req.cookies.refreshToken || req.body.refreshToken;

      if (userId) {
        await authService.logout(userId, refreshToken);
      }

      // Clear refresh token cookie
      res.clearCookie('refreshToken');

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Logged out successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/auth/change-password
   * Change user password
   */
  async changePassword(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;
      const { currentPassword, newPassword } = req.body;

      await authService.changePassword(userId, currentPassword, newPassword);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Password changed successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/auth/forgot-password
   * Request password reset email
   */
  async forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email } = req.body;

      // TODO: Implement password reset token generation and email sending
      logger.info(`Password reset requested for: ${email}`);

      // Always return success to prevent email enumeration
      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'If the email exists, a password reset link has been sent',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/auth/reset-password
   * Reset password using token
   */
  async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token, newPassword } = req.body;

      // TODO: Implement password reset
      logger.info(`Password reset attempted with token`);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Password reset successful',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/auth/me
   * Get current user profile
   */
  async getCurrentUser(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.userId;

      // User is already attached to request by auth middleware
      // Fetch fresh data if needed
      const { User } = await import('../models/index.js');
      const user = await User.findById(userId).select('-password -refreshTokens -loginAttempts');

      if (!user) {
        res.status(HTTP_STATUS.NOT_FOUND).json({
          success: false,
          message: 'User not found',
        });
        return;
      }

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: {
          user: {
            id: user._id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            phone: user.phone,
            role: user.role,
            permissions: user.permissions,
            avatar: user.avatar,
            isEmailVerified: user.isEmailVerified,
            isPhoneVerified: user.isPhoneVerified,
            preferences: user.preferences,
            createdAt: user.createdAt,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/auth/profile
   * Update user profile
   */
  async updateProfile(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;
      const { firstName, lastName, phone, avatar, address, preferences } = req.body;

      const { User } = await import('../models/index.js');
      const user = await User.findByIdAndUpdate(
        userId,
        {
          $set: {
            ...(firstName && { firstName }),
            ...(lastName && { lastName }),
            ...(phone && { phone }),
            ...(avatar && { avatar }),
            ...(address && { address }),
            ...(preferences && { preferences }),
          },
        },
        { new: true }
      ).select('-password -refreshTokens -loginAttempts');

      if (!user) {
        res.status(HTTP_STATUS.NOT_FOUND).json({
          success: false,
          message: 'User not found',
        });
        return;
      }

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Profile updated successfully',
        data: { user },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/auth/admin/create
   * Create admin user - role creation rules are enforced
   */
  async createAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const createdBy = req.user!.userId;
      const creatorRole = req.user!.role;
      const { email, password, firstName, lastName, phone, role, organizationId } = req.body;

      // Validate role is admin role (not SuperAdmin - can't be created via API)
      if (![USER_ROLES.ADMIN_1, USER_ROLES.ADMIN_2, USER_ROLES.ADMIN_3].includes(role)) {
        res.status(HTTP_STATUS.BAD_REQUEST).json({
          success: false,
          message: 'Invalid admin role. SuperAdmin cannot be created via API.',
        });
        return;
      }

      const admin = await authService.createAdmin(
        {
          email,
          password,
          firstName,
          lastName,
          phone,
          role,
          organizationId: organizationId || req.user!.organizationId,
        },
        createdBy,
        creatorRole,
        req.ip || req.socket.remoteAddress || 'unknown'
      );

      res.status(HTTP_STATUS.CREATED).json({
        success: true,
        message: 'Admin created successfully',
        data: {
          user: {
            id: admin._id,
            email: admin.email,
            firstName: admin.firstName,
            lastName: admin.lastName,
            role: admin.role,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/auth/creatable-roles
   * Get roles that the current user can create
   */
  async getCreatableRoles(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const creatorRole = req.user!.role;
      const creatableRoles = authService.getCreatableRoles(creatorRole);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: {
          creatableRoles,
          creatorRole,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

// Export singleton instance
export const authController = new AuthController();
export default authController;
