/**
 * =================================================================
 * BANKQUET - AUTHENTICATION MIDDLEWARE
 * =================================================================
 * JWT-based authentication with role verification.
 * Implements RBAC + ABAC for fine-grained access control.
 * =================================================================
 */

import { Response, NextFunction, RequestHandler } from 'express';
import { verifyAccessToken } from '../utils/jwt.js';
import { 
  UnauthorizedError, 
  ForbiddenError, 
  TokenExpiredError,
  TokenInvalidError 
} from '../utils/errors.js';
import { 
  UserRole, 
  Permission,
  ROLE_PERMISSIONS,
  ROLE_HIERARCHY,
  USER_ROLES
} from '../constants/index.js';
import { AuthenticatedRequest, AuthenticatedUser } from '../types/index.js';
import { User } from '../models/index.js';
import { logger } from '../utils/logger.js';

/**
 * Extract bearer token from Authorization header
 */
const extractBearerToken = (authHeader: string | undefined): string | null => {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7);
};

/**
 * Core authentication middleware
 * Verifies JWT and attaches user to request
 */
export const authenticate: RequestHandler = async (
  req,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = extractBearerToken(req.headers.authorization);

    if (!token) {
      throw new UnauthorizedError('No authentication token provided');
    }

    // Verify token
    const payload = verifyAccessToken(token);

    // Verify user still exists and is active
    const user = await User.findById(payload.userId).select('isActive role email');
    
    if (!user || !user.isActive) {
      throw new UnauthorizedError('User account is inactive or not found');
    }

    // Get permissions for the role
    const permissions = ROLE_PERMISSIONS[payload.role] || [];

    // Attach user data to request
    const authenticatedUser: AuthenticatedUser = {
      userId: payload.userId,
      id: payload.userId, // Alias for backward compatibility
      email: payload.email,
      role: payload.role,
      organizationId: payload.organizationId,
      sessionId: payload.sessionId,
      permissions: [...permissions],
    };

    (req as AuthenticatedRequest).user = authenticatedUser;
    
    next();
  } catch (error) {
    if (error instanceof TokenExpiredError || error instanceof TokenInvalidError) {
      next(error);
      return;
    }
    if (error instanceof UnauthorizedError) {
      next(error);
      return;
    }
    logger.error('Authentication error:', error);
    next(new UnauthorizedError('Authentication failed'));
  }
};

/**
 * Optional authentication middleware
 * Attaches user if token present, but doesn't require it
 */
export const optionalAuth: RequestHandler = async (
  req,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = extractBearerToken(req.headers.authorization);

    if (!token) {
      next();
      return;
    }

    const payload = verifyAccessToken(token);
    const user = await User.findById(payload.userId).select('isActive role email');

    if (user && user.isActive) {
      const permissions = ROLE_PERMISSIONS[payload.role] || [];
      
      (req as AuthenticatedRequest).user = {
        userId: payload.userId,
        email: payload.email,
        role: payload.role,
        organizationId: payload.organizationId,
        sessionId: payload.sessionId,
        permissions: [...permissions],
      };
    }

    next();
  } catch {
    // Ignore errors for optional auth
    next();
  }
};

/**
 * Role-based authorization middleware factory
 * Restricts access to specific roles
 * 
 * @param allowedRoles - Array of roles that can access the route
 * @returns Express middleware function
 * 
 * @example
 * router.get('/admin', authenticate, authorize([USER_ROLES.ADMIN_3]), handler);
 */
export const authorize = (allowedRoles: UserRole[]): RequestHandler => {
  return (req, res: Response, next: NextFunction): void => {
    const user = (req as AuthenticatedRequest).user;

    if (!user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    if (!allowedRoles.includes(user.role)) {
      logger.warn(`Access denied: User ${user.userId} with role ${user.role} attempted to access restricted route`);
      next(new ForbiddenError(`Role ${user.role} is not authorized for this action`));
      return;
    }

    next();
  };
};

/**
 * Permission-based authorization middleware factory
 * Restricts access based on specific permissions
 * 
 * @param requiredPermissions - Permissions required to access the route
 * @param requireAll - If true, user must have ALL permissions; if false, ANY permission suffices
 * @returns Express middleware function
 * 
 * @example
 * router.post('/booking', authenticate, requirePermissions(['create:booking']), handler);
 */
export const requirePermissions = (
  requiredPermissions: Permission[],
  requireAll: boolean = true
): RequestHandler => {
  return (req, res: Response, next: NextFunction): void => {
    const user = (req as AuthenticatedRequest).user;

    if (!user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    const hasPermission = requireAll
      ? requiredPermissions.every((p) => user.permissions.includes(p))
      : requiredPermissions.some((p) => user.permissions.includes(p));

    if (!hasPermission) {
      logger.warn(
        `Permission denied: User ${user.userId} lacks required permissions: ${requiredPermissions.join(', ')}`
      );
      next(new ForbiddenError('Insufficient permissions for this action'));
      return;
    }

    next();
  };
};

/**
 * Hierarchical role authorization middleware
 * Allows access to users with role at or above specified level
 * 
 * @param minimumRole - Minimum role level required
 * @returns Express middleware function
 * 
 * @example
 * router.get('/reports', authenticate, requireMinRole(USER_ROLES.ADMIN_2), handler);
 */
export const requireMinRole = (minimumRole: UserRole): RequestHandler => {
  return (req, res: Response, next: NextFunction): void => {
    const user = (req as AuthenticatedRequest).user;

    if (!user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    const userRoleIndex = ROLE_HIERARCHY.indexOf(user.role);
    const minRoleIndex = ROLE_HIERARCHY.indexOf(minimumRole);

    if (userRoleIndex < minRoleIndex) {
      next(new ForbiddenError(`Minimum role of ${minimumRole} required`));
      return;
    }

    next();
  };
};

/**
 * Resource ownership verification middleware factory
 * Ensures user owns the resource or has override permissions
 * 
 * @param getResourceOwnerId - Function to extract owner ID from request
 * @param overrideRoles - Roles that can access any resource
 * @returns Express middleware function
 * 
 * @example
 * router.put('/booking/:id', authenticate, requireOwnership(
 *   (req) => req.booking.customerId.toString(),
 *   [USER_ROLES.ADMIN_3]
 * ), handler);
 */
export const requireOwnership = (
  getResourceOwnerId: (req: AuthenticatedRequest) => string | Promise<string>,
  overrideRoles: UserRole[] = [USER_ROLES.ADMIN_3]
): RequestHandler => {
  return async (req, res: Response, next: NextFunction): Promise<void> => {
    const user = (req as AuthenticatedRequest).user;

    if (!user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    // Check if user has override role
    if (overrideRoles.includes(user.role)) {
      next();
      return;
    }

    try {
      const ownerId = await getResourceOwnerId(req as AuthenticatedRequest);

      if (ownerId !== user.userId) {
        next(new ForbiddenError('You do not have access to this resource'));
        return;
      }

      next();
    } catch (error) {
      logger.error('Error verifying resource ownership:', error);
      next(new ForbiddenError('Unable to verify resource ownership'));
    }
  };
};

/**
 * Admin-only shortcut middleware
 * Allows any admin role (Admin1, Admin2, Admin3)
 */
export const adminOnly: RequestHandler = authorize([
  USER_ROLES.ADMIN_1,
  USER_ROLES.ADMIN_2,
  USER_ROLES.ADMIN_3,
]);

/**
 * Top-level admin (Admin3) only shortcut middleware
 */
export const topAdminOnly: RequestHandler = authorize([USER_ROLES.ADMIN_3]);

/**
 * Customer-only shortcut middleware
 */
export const customerOnly: RequestHandler = authorize([USER_ROLES.CUSTOMER]);

export default {
  authenticate,
  optionalAuth,
  authorize,
  requirePermissions,
  requireMinRole,
  requireOwnership,
  adminOnly,
  topAdminOnly,
  customerOnly,
};
