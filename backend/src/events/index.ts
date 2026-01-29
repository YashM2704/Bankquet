/**
 * =================================================================
 * BANKQUET - EVENT EMITTER
 * =================================================================
 * Domain-driven event system for decoupled communication.
 * Enables loose coupling between services and enables:
 * - Real-time notifications
 * - Audit trail generation
 * - Email/SMS triggers
 * - WebSocket broadcasts
 * =================================================================
 */

import { EventEmitter as NodeEventEmitter } from 'node:events';
import { logger } from '../utils/logger.js';
import { DOMAIN_EVENTS, SOCKET_EVENTS } from '../constants/index.js';

/**
 * Event payload types for type safety
 */
export interface BookingEventPayload {
  bookingId: string;
  bookingNumber: string;
  customerId: string;
  hallIds: string[];
  status: string;
  previousStatus?: string;
  eventDate?: string;
  totalAmount?: number;
  updatedBy?: string;
  reason?: string;
}

export interface PaymentEventPayload {
  paymentId: string;
  bookingId: string;
  customerId: string;
  amount: number;
  currency: string;
  status: string;
  gateway?: string;
  errorCode?: string;
  errorMessage?: string;
  refundAmount?: number;
  totalRefunded?: number;
}

export interface HallEventPayload {
  hallId: string;
  hallName: string;
  organizationId: string;
  action: 'created' | 'updated' | 'activated' | 'deactivated' | 'locked';
  updatedBy?: string;
  changes?: Record<string, unknown>;
}

export interface UserEventPayload {
  userId: string;
  email: string;
  role: string;
  action: 'registered' | 'logged_in' | 'logged_out' | 'password_changed' | 'profile_updated' | 'role_changed';
  ip?: string;
}

export interface NotificationEventPayload {
  recipientId: string;
  recipientEmail?: string;
  recipientPhone?: string;
  type: string;
  title: string;
  message: string;
  channels: ('IN_APP' | 'EMAIL' | 'SMS' | 'PUSH')[];
  data?: Record<string, unknown>;
}

export interface InvoiceEventPayload {
  invoiceId: string;
  invoiceNumber: string;
  bookingId: string;
  customerId: string;
  totalAmount: number;
  status: 'GENERATED' | 'SENT' | 'PAID';
}

/**
 * Type-safe event map
 */
export interface DomainEvents {
  // Booking events
  'booking:created': BookingEventPayload;
  'booking:updated': BookingEventPayload;
  'booking:status_changed': BookingEventPayload;
  'booking:documents_approved': BookingEventPayload;
  'booking:documents_change_requested': BookingEventPayload;
  'booking:documents_rejected': BookingEventPayload;
  'booking:payment_requested': BookingEventPayload;
  'booking:payment_verified': BookingEventPayload;
  'booking:final_approved': BookingEventPayload;
  'booking:final_rejected': BookingEventPayload;
  'booking:cancelled': BookingEventPayload;
  'booking:completed': BookingEventPayload;

  // Payment events
  'payment:initiated': PaymentEventPayload;
  'payment:completed': PaymentEventPayload;
  'payment:failed': PaymentEventPayload;
  'payment:refunded': PaymentEventPayload;

  // Hall events
  'hall:created': HallEventPayload;
  'hall:updated': HallEventPayload;
  'hall:availability_changed': HallEventPayload;

  // User events
  'user:registered': UserEventPayload;
  'user:logged_in': UserEventPayload;
  'user:logged_out': UserEventPayload;
  'user:password_changed': UserEventPayload;
  'user:profile_updated': UserEventPayload;

  // Invoice events
  'invoice:generated': InvoiceEventPayload;
  'invoice:sent': InvoiceEventPayload;

  // Notification events
  'notification:send': NotificationEventPayload;
}

/**
 * Typed Event Emitter Class
 * Extends Node.js EventEmitter with TypeScript support
 */
class TypedEventEmitter extends NodeEventEmitter {
  /**
   * Emit a typed event
   */
  emitEvent<K extends keyof DomainEvents>(
    event: K,
    payload: DomainEvents[K]
  ): boolean {
    logger.debug(`Event emitted: ${event}`, { payload });
    return this.emit(event, payload);
  }

  /**
   * Listen for a typed event
   */
  onEvent<K extends keyof DomainEvents>(
    event: K,
    listener: (payload: DomainEvents[K]) => void
  ): this {
    return this.on(event, listener);
  }

  /**
   * Listen once for a typed event
   */
  onceEvent<K extends keyof DomainEvents>(
    event: K,
    listener: (payload: DomainEvents[K]) => void
  ): this {
    return this.once(event, listener);
  }

  /**
   * Remove a typed event listener
   */
  offEvent<K extends keyof DomainEvents>(
    event: K,
    listener: (payload: DomainEvents[K]) => void
  ): this {
    return this.off(event, listener);
  }
}

/**
 * Create and configure the event emitter
 */
const createEventEmitter = (): TypedEventEmitter => {
  const emitter = new TypedEventEmitter();

  // Increase max listeners for high-throughput scenarios
  emitter.setMaxListeners(100);

  // Global error handler for event processing
  emitter.on('error', (error) => {
    logger.error('Event emitter error:', error);
  });

  // Log all events in development
  if (process.env.NODE_ENV === 'development') {
    emitter.on('newListener', (event: string) => {
      logger.debug(`New listener registered for: ${event}`);
    });
  }

  return emitter;
};

/**
 * Event Handler Registry
 * Centralized registration of event handlers
 */
export const registerEventHandlers = (emitter: TypedEventEmitter): void => {
  // Booking status change handler
  emitter.onEvent('booking:status_changed', async (payload) => {
    logger.info(`Booking status changed: ${payload.bookingNumber} -> ${payload.status}`);
    
    // Trigger notification
    emitter.emit('notification:send', {
      recipientId: payload.customerId,
      type: 'BOOKING_STATUS_UPDATE',
      title: 'Booking Status Updated',
      message: `Your booking ${payload.bookingNumber} status has been updated to ${payload.status}`,
      channels: ['IN_APP', 'EMAIL'] as ('IN_APP' | 'EMAIL')[],
      data: payload,
    });
  });

  // Booking created handler
  emitter.onEvent('booking:created', async (payload) => {
    logger.info(`New booking created: ${payload.bookingNumber}`);
    
    emitter.emit('notification:send', {
      recipientId: payload.customerId,
      type: 'BOOKING_CREATED',
      title: 'Booking Received',
      message: `Your booking ${payload.bookingNumber} has been received and is pending review`,
      channels: ['IN_APP', 'EMAIL'] as ('IN_APP' | 'EMAIL')[],
      data: payload,
    });
  });

  // Payment completed handler
  emitter.onEvent('payment:completed', async (payload) => {
    logger.info(`Payment completed: ${payload.paymentId}`);
    
    emitter.emit('notification:send', {
      recipientId: payload.customerId,
      type: 'PAYMENT_CONFIRMED',
      title: 'Payment Confirmed',
      message: `Your payment of ${payload.amount} ${payload.currency} has been confirmed`,
      channels: ['IN_APP', 'EMAIL', 'SMS'] as ('IN_APP' | 'EMAIL' | 'SMS')[],
      data: payload,
    });
  });

  // Payment failed handler
  emitter.onEvent('payment:failed', async (payload) => {
    logger.warn(`Payment failed: ${payload.paymentId}`, { error: payload.errorMessage });
    
    emitter.emit('notification:send', {
      recipientId: payload.customerId,
      type: 'PAYMENT_FAILED',
      title: 'Payment Failed',
      message: `Your payment could not be processed. Error: ${payload.errorMessage}`,
      channels: ['IN_APP', 'EMAIL'] as ('IN_APP' | 'EMAIL')[],
      data: payload,
    });
  });

  // Final approval handler
  emitter.onEvent('booking:final_approved', async (payload) => {
    logger.info(`Booking approved: ${payload.bookingNumber}`);
    
    emitter.emit('notification:send', {
      recipientId: payload.customerId,
      type: 'BOOKING_CONFIRMED',
      title: 'Booking Confirmed!',
      message: `Great news! Your booking ${payload.bookingNumber} has been confirmed for ${payload.eventDate}`,
      channels: ['IN_APP', 'EMAIL', 'SMS'] as ('IN_APP' | 'EMAIL' | 'SMS')[],
      data: payload,
    });

    // Trigger invoice generation event
    emitter.emit('invoice:generated' as keyof DomainEvents, {
      invoiceId: '',
      invoiceNumber: '',
      bookingId: payload.bookingId,
      customerId: payload.customerId,
      totalAmount: payload.totalAmount || 0,
      status: 'GENERATED',
    } as InvoiceEventPayload);
  });

  // Cancellation handler
  emitter.onEvent('booking:cancelled', async (payload) => {
    logger.info(`Booking cancelled: ${payload.bookingNumber}`);
    
    emitter.emit('notification:send', {
      recipientId: payload.customerId,
      type: 'BOOKING_CANCELLED',
      title: 'Booking Cancelled',
      message: `Your booking ${payload.bookingNumber} has been cancelled. Reason: ${payload.reason || 'Not specified'}`,
      channels: ['IN_APP', 'EMAIL'] as ('IN_APP' | 'EMAIL')[],
      data: payload,
    });
  });

  // User registration handler
  emitter.onEvent('user:registered', async (payload) => {
    logger.info(`New user registered: ${payload.email}`);
    
    emitter.emit('notification:send', {
      recipientId: payload.userId,
      recipientEmail: payload.email,
      type: 'WELCOME',
      title: 'Welcome to Bankquet!',
      message: 'Thank you for registering. Start exploring our premium banquet halls!',
      channels: ['EMAIL'] as ('EMAIL')[],
      data: payload,
    });
  });

  logger.info('Event handlers registered successfully');
};

// Create singleton instance
export const eventEmitter = createEventEmitter();

// Register handlers
registerEventHandlers(eventEmitter);

export default eventEmitter;
