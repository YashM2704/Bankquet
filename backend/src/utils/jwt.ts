/**
 * =================================================================
 * BANKQUET - JWT UTILITIES
 * =================================================================
 * JWT token generation and verification utilities.
 * Supports access tokens and refresh tokens with rotation.
 * =================================================================
 */

import jwt, { JwtPayload, SignOptions } from 'jsonwebtoken';
import { config } from '../config/index.js';
import { UserRole } from '../constants/index.js';
import { TokenExpiredError, TokenInvalidError } from './errors.js';

/**
 * JWT payload structure for access tokens
 */
export interface AccessTokenPayload {
  userId: string;
  email: string;
  role: UserRole;
  organizationId?: string;
  sessionId: string;
}

/**
 * JWT payload structure for refresh tokens
 */
export interface RefreshTokenPayload {
  userId: string;
  sessionId: string;
  tokenVersion: number;
}

/**
 * Token pair returned after authentication
 */
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: Date;
  refreshTokenExpiresAt: Date;
}

/**
 * Parse duration string to milliseconds
 * Supports: '15m', '1h', '7d', '30d'
 */
const parseDuration = (duration: string): number => {
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) {
    throw new Error(`Invalid duration format: ${duration}`);
  }

  const value = parseInt(match[1]!, 10);
  const unit = match[2];

  switch (unit) {
    case 's':
      return value * 1000;
    case 'm':
      return value * 60 * 1000;
    case 'h':
      return value * 60 * 60 * 1000;
    case 'd':
      return value * 24 * 60 * 60 * 1000;
    default:
      throw new Error(`Invalid duration unit: ${unit}`);
  }
};

/**
 * Generate access token
 */
export const generateAccessToken = (payload: AccessTokenPayload): string => {
  const options: SignOptions = {
    expiresIn: config.jwt.accessExpiry,
    issuer: config.app.name,
    audience: config.app.url,
    subject: payload.userId,
  };

  return jwt.sign(payload, config.jwt.accessSecret, options);
};

/**
 * Generate refresh token
 */
export const generateRefreshToken = (payload: RefreshTokenPayload): string => {
  const options: SignOptions = {
    expiresIn: config.jwt.refreshExpiry,
    issuer: config.app.name,
    audience: config.app.url,
    subject: payload.userId,
  };

  return jwt.sign(payload, config.jwt.refreshSecret, options);
};

/**
 * Generate token pair (access + refresh)
 */
export const generateTokenPair = (
  accessPayload: AccessTokenPayload,
  refreshPayload: RefreshTokenPayload
): TokenPair => {
  const accessToken = generateAccessToken(accessPayload);
  const refreshToken = generateRefreshToken(refreshPayload);

  const now = Date.now();
  const accessTokenExpiresAt = new Date(now + parseDuration(config.jwt.accessExpiry));
  const refreshTokenExpiresAt = new Date(now + parseDuration(config.jwt.refreshExpiry));

  return {
    accessToken,
    refreshToken,
    accessTokenExpiresAt,
    refreshTokenExpiresAt,
  };
};

/**
 * Verify access token
 */
export const verifyAccessToken = (token: string): AccessTokenPayload => {
  try {
    const decoded = jwt.verify(token, config.jwt.accessSecret, {
      issuer: config.app.name,
      audience: config.app.url,
    }) as JwtPayload & AccessTokenPayload;

    return {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role,
      organizationId: decoded.organizationId,
      sessionId: decoded.sessionId,
    };
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new TokenExpiredError('access');
    }
    throw new TokenInvalidError();
  }
};

/**
 * Verify refresh token
 */
export const verifyRefreshToken = (token: string): RefreshTokenPayload => {
  try {
    const decoded = jwt.verify(token, config.jwt.refreshSecret, {
      issuer: config.app.name,
      audience: config.app.url,
    }) as JwtPayload & RefreshTokenPayload;

    return {
      userId: decoded.userId,
      sessionId: decoded.sessionId,
      tokenVersion: decoded.tokenVersion,
    };
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new TokenExpiredError('refresh');
    }
    throw new TokenInvalidError();
  }
};

/**
 * Decode token without verification (for debugging)
 */
export const decodeToken = (token: string): JwtPayload | null => {
  try {
    return jwt.decode(token) as JwtPayload | null;
  } catch {
    return null;
  }
};

/**
 * Get token expiration time
 */
export const getTokenExpiration = (token: string): Date | null => {
  const decoded = decodeToken(token);
  if (!decoded || !decoded.exp) {
    return null;
  }
  return new Date(decoded.exp * 1000);
};

/**
 * Check if token is expired
 */
export const isTokenExpired = (token: string): boolean => {
  const expiration = getTokenExpiration(token);
  if (!expiration) {
    return true;
  }
  return expiration < new Date();
};

export default {
  generateAccessToken,
  generateRefreshToken,
  generateTokenPair,
  verifyAccessToken,
  verifyRefreshToken,
  decodeToken,
  getTokenExpiration,
  isTokenExpired,
};
