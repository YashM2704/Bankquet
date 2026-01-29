/**
 * =================================================================
 * BANKQUET - TYPE DEFINITIONS
 * =================================================================
 * Global type definitions for the application.
 * Extends Express types for authentication.
 * =================================================================
 */

import { Request } from 'express';
import { UserRole, Permission } from '../constants/index.js';

/**
 * Authenticated user data attached to request
 */
export interface AuthenticatedUser {
  userId: string;  id: string; // Alias for userId for backward compatibility  email: string;
  role: UserRole;
  organizationId?: string;
  sessionId: string;
  permissions: Permission[];
}

/**
 * Extended Express Request with authentication
 */
export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

/**
 * Pagination parameters
 */
export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
}

/**
 * Paginated response structure
 */
export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    itemsPerPage: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

/**
 * API Response wrapper
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  meta?: {
    timestamp: string;
    requestId?: string;
    [key: string]: unknown;
  };
}

/**
 * Sort options
 */
export interface SortOptions {
  field: string;
  order: 'asc' | 'desc';
}

/**
 * Filter options for queries
 */
export interface FilterOptions {
  [key: string]: string | number | boolean | Date | string[] | undefined;
}

/**
 * Date range filter
 */
export interface DateRangeFilter {
  startDate?: Date;
  endDate?: Date;
}

/**
 * Service result wrapper for consistent error handling
 */
export type ServiceResult<T, E = Error> = 
  | { success: true; data: T }
  | { success: false; error: E };

/**
 * Async service function type
 */
export type AsyncServiceFn<T, P extends unknown[] = []> = (
  ...args: P
) => Promise<ServiceResult<T>>;

/**
 * Event payload types
 */
export interface BookingEventPayload {
  bookingId: string;
  bookingNumber: string;
  customerId: string;
  status: string;
  previousStatus?: string;
  halls: Array<{
    hallId: string;
    hallName: string;
    date: string;
    timeSlot: string;
  }>;
  metadata?: Record<string, unknown>;
}

export interface PaymentEventPayload {
  paymentId: string;
  bookingId: string;
  customerId: string;
  amount: number;
  currency: string;
  status: string;
  gateway: string;
  metadata?: Record<string, unknown>;
}

export interface NotificationEventPayload {
  userId: string;
  type: string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  channels: string[];
}

/**
 * Socket room types
 */
export type SocketRoom = 
  | `user:${string}`
  | `booking:${string}`
  | `hall:${string}`
  | `admin:${string}`
  | `organization:${string}`;

/**
 * Request context for logging and tracing
 */
export interface RequestContext {
  requestId: string;
  userId?: string;
  userRole?: string;
  ip: string;
  userAgent?: string;
  path: string;
  method: string;
  timestamp: Date;
}
