/**
 * =================================================================
 * BANKQUET - AUTHENTICATION SERVICE
 * =================================================================
 * Handles user authentication, token management, and sessions.
 * Implements refresh token rotation for security.
 * =================================================================
 */

import { v4 as uuidv4 } from 'uuid';
import mongoose from 'mongoose';
import { User, IUser } from '../models/index.js';
import { 
  generateTokenPair, 
  verifyRefreshToken,
  TokenPair,
  AccessTokenPayload,
  RefreshTokenPayload
} from '../utils/jwt.js';
import {
  UnauthorizedError,
  BadRequestError,
  NotFoundError,
  ConflictError,
  ForbiddenError,
} from '../utils/errors.js';
import { USER_ROLES, UserRole, AUDIT_ACTIONS, ROLE_CREATION_RULES } from '../constants/index.js';
import { logger, logAuditEvent } from '../utils/logger.js';
import { config } from '../config/index.js';

/**
 * Registration input data
 */
export interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  organizationId?: string;
}

/**
 * Login input data
 */
export interface LoginInput {
  email: string;
  password: string;
  userAgent?: string;
  ip?: string;
}

/**
 * Authentication result
 */
export interface AuthResult {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: UserRole;
    organizationId?: string;
  };
  tokens: TokenPair;
}

/**
 * Authentication Service Class
 * Handles all authentication-related operations
 */
export class AuthService {
  /**
   * Register a new customer user
   */
  async register(input: RegisterInput, ip: string = 'unknown'): Promise<AuthResult> {
    const { email, password, firstName, lastName, phone, organizationId } = input;

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      throw new ConflictError('Email already registered');
    }

    // Create new user
    const user = new User({
      email: email.toLowerCase(),
      password,
      firstName,
      lastName,
      phone,
      role: USER_ROLES.CUSTOMER,
      organizationId,
      isActive: true,
      isEmailVerified: false, // Require email verification in production
    });

    await user.save();

    // Generate session ID for token tracking
    const sessionId = uuidv4();

    // Generate tokens
    const accessPayload: AccessTokenPayload = {
      userId: user._id.toString(),
      email: user.email,
      role: user.role as UserRole,
      organizationId: user.organizationId?.toString(),
      sessionId,
    };

    const refreshPayload: RefreshTokenPayload = {
      userId: user._id.toString(),
      sessionId,
      tokenVersion: 0,
    };

    const tokens = generateTokenPair(accessPayload, refreshPayload);

    // Store refresh token
    await user.addRefreshToken(
      tokens.refreshToken,
      tokens.refreshTokenExpiresAt,
      input.userAgent,
      ip
    );

    // Log audit event
    logAuditEvent(AUDIT_ACTIONS.USER_REGISTERED, user._id.toString(), {
      email: user.email,
      role: user.role,
      ip,
    });

    logger.info(`New user registered: ${user.email}`);

    return {
      user: {
        id: user._id.toString(),
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role as UserRole,
        organizationId: user.organizationId?.toString(),
      },
      tokens,
    };
  }

  /**
   * Login user with email and password
   */
  async login(input: LoginInput): Promise<AuthResult> {
    const { email, password, userAgent, ip = 'unknown' } = input;

    // Find user with password field
    const user = await User.findOne({ email: email.toLowerCase() })
      .select('+password +refreshTokens +loginAttempts +lockUntil');

    if (!user) {
      throw new UnauthorizedError('Invalid credentials');
    }

    // Check if account is locked
    if (user.isLocked()) {
      throw new UnauthorizedError('Account is temporarily locked. Please try again later.');
    }

    // Check if user is active
    if (!user.isActive) {
      throw new UnauthorizedError('Account is deactivated. Please contact support.');
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    
    if (!isPasswordValid) {
      await user.incrementLoginAttempts();
      throw new UnauthorizedError('Invalid credentials');
    }

    // Reset login attempts on successful login
    await user.resetLoginAttempts();

    // Generate session ID
    const sessionId = uuidv4();

    // Generate tokens
    const accessPayload: AccessTokenPayload = {
      userId: user._id.toString(),
      email: user.email,
      role: user.role as UserRole,
      organizationId: user.organizationId?.toString(),
      sessionId,
    };

    const refreshPayload: RefreshTokenPayload = {
      userId: user._id.toString(),
      sessionId,
      tokenVersion: 0,
    };

    const tokens = generateTokenPair(accessPayload, refreshPayload);

    // Store refresh token (implements rotation by limiting stored tokens)
    await user.addRefreshToken(
      tokens.refreshToken,
      tokens.refreshTokenExpiresAt,
      userAgent,
      ip
    );

    // Log audit event
    logAuditEvent(AUDIT_ACTIONS.USER_LOGIN, user._id.toString(), {
      email: user.email,
      ip,
      userAgent,
    });

    logger.info(`User logged in: ${user.email}`);

    return {
      user: {
        id: user._id.toString(),
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role as UserRole,
        organizationId: user.organizationId?.toString(),
      },
      tokens,
    };
  }

  /**
   * Refresh access token using refresh token
   * Implements refresh token rotation
   */
  async refreshTokens(
    refreshToken: string,
    userAgent?: string,
    ip: string = 'unknown'
  ): Promise<TokenPair> {
    // Verify refresh token
    const payload = verifyRefreshToken(refreshToken);

    // Find user and verify token is still valid
    const user = await User.findById(payload.userId).select('+refreshTokens');
    
    if (!user || !user.isActive) {
      throw new UnauthorizedError('User not found or inactive');
    }

    // Check if refresh token exists in user's token list
    const tokenRecord = user.refreshTokens.find(
      (rt) => rt.token === refreshToken && rt.expiresAt > new Date()
    );

    if (!tokenRecord) {
      // Token not found - possible token reuse attack
      logger.warn(`Refresh token reuse detected for user: ${user.email}`);
      // Invalidate all tokens for security
      await user.clearAllRefreshTokens();
      throw new UnauthorizedError('Invalid refresh token. Please login again.');
    }

    // Remove old refresh token (rotation)
    await user.removeRefreshToken(refreshToken);

    // Generate new token pair
    const sessionId = payload.sessionId;
    
    const accessPayload: AccessTokenPayload = {
      userId: user._id.toString(),
      email: user.email,
      role: user.role as UserRole,
      organizationId: user.organizationId?.toString(),
      sessionId,
    };

    const refreshPayload: RefreshTokenPayload = {
      userId: user._id.toString(),
      sessionId,
      tokenVersion: payload.tokenVersion + 1,
    };

    const tokens = generateTokenPair(accessPayload, refreshPayload);

    // Store new refresh token
    await user.addRefreshToken(
      tokens.refreshToken,
      tokens.refreshTokenExpiresAt,
      userAgent,
      ip
    );

    logger.debug(`Tokens refreshed for user: ${user.email}`);

    return tokens;
  }

  /**
   * Logout user - invalidate refresh token
   */
  async logout(
    userId: string,
    refreshToken?: string,
    ip: string = 'unknown'
  ): Promise<void> {
    const user = await User.findById(userId).select('+refreshTokens');

    if (!user) {
      throw new NotFoundError('User');
    }

    if (refreshToken) {
      // Logout from current device only
      await user.removeRefreshToken(refreshToken);
    } else {
      // Logout from all devices
      await user.clearAllRefreshTokens();
    }

    logAuditEvent(AUDIT_ACTIONS.USER_LOGOUT, userId, {
      ip,
      logoutAll: !refreshToken,
    });

    logger.info(`User logged out: ${user.email}`);
  }

  /**
   * Change user password
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    ip: string = 'unknown'
  ): Promise<void> {
    const user = await User.findById(userId).select('+password +refreshTokens');

    if (!user) {
      throw new NotFoundError('User');
    }

    // Verify current password
    const isValid = await user.comparePassword(currentPassword);
    if (!isValid) {
      throw new BadRequestError('Current password is incorrect');
    }

    // Update password
    user.password = newPassword;
    await user.save();

    // Invalidate all refresh tokens (force re-login)
    await user.clearAllRefreshTokens();

    logAuditEvent(AUDIT_ACTIONS.USER_PASSWORD_CHANGED, userId, {
      ip,
    });

    logger.info(`Password changed for user: ${user.email}`);
  }

  /**
   * Get user by ID
   */
  async getUserById(userId: string): Promise<IUser | null> {
    return User.findById(userId);
  }

  /**
   * Create admin user with role creation rules enforcement
   */
  async createAdmin(
    input: RegisterInput & { role: UserRole },
    createdBy: string,
    creatorRole: UserRole,
    ip: string = 'unknown'
  ): Promise<IUser> {
    const { email, password, firstName, lastName, phone, role, organizationId } = input;

    // Validate role is an admin role
    const adminRoles = [USER_ROLES.ADMIN_1, USER_ROLES.ADMIN_2, USER_ROLES.ADMIN_3];
    if (!adminRoles.includes(role)) {
      throw new BadRequestError('Invalid admin role');
    }

    // Enforce role creation rules
    const allowedRolesToCreate = ROLE_CREATION_RULES[creatorRole] || [];
    if (!allowedRolesToCreate.includes(role)) {
      logger.warn(`Role creation denied: ${creatorRole} attempted to create ${role}`);
      throw new ForbiddenError(`Role ${creatorRole} is not authorized to create ${role}`);
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      throw new ConflictError('Email already registered');
    }

    // Create admin user
    const admin = new User({
      email: email.toLowerCase(),
      password,
      firstName,
      lastName,
      phone,
      role,
      organizationId,
      isActive: true,
      isEmailVerified: true, // Admin accounts are pre-verified
      createdBy: new mongoose.Types.ObjectId(createdBy),
    });

    await admin.save();

    logAuditEvent(AUDIT_ACTIONS.ADMIN_CREATED, createdBy, {
      newAdminId: admin._id.toString(),
      newAdminEmail: admin.email,
      newAdminRole: admin.role,
      creatorRole,
      ip,
    });

    logger.info(`Admin created: ${admin.email} with role ${admin.role} by ${creatorRole}`);

    return admin;
  }

  /**
   * Get roles that a user can create based on their role
   */
  getCreatableRoles(creatorRole: UserRole): UserRole[] {
    return [...(ROLE_CREATION_RULES[creatorRole] || [])];
  }
}

// Export singleton instance
export const authService = new AuthService();
export default authService;
