/**
 * =================================================================
 * BANKQUET - PAYMENT SERVICE
 * =================================================================
 * Payment processing with idempotency and gateway abstraction.
 * Supports mock, Stripe, and Razorpay gateways.
 * =================================================================
 */

import { v4 as uuidv4 } from 'uuid';
import mongoose from 'mongoose';
import { Payment, IPayment, Booking } from '../models/index.js';
import { withTransaction } from '../config/database.js';
import {
  PaymentError,
  NotFoundError,
  BadRequestError,
} from '../utils/errors.js';
import {
  PAYMENT_STATUS,
  PaymentStatus,
  PAYMENT_GATEWAY,
  PaymentGateway,
  BOOKING_STATUS,
  AUDIT_ACTIONS,
} from '../constants/index.js';
import { config } from '../config/index.js';
import { logger, logAuditEvent } from '../utils/logger.js';
import { eventEmitter } from '../events/index.js';

/**
 * Payment initiation input
 */
export interface InitiatePaymentInput {
  bookingId: string;
  customerId: string;
  amount: number;
  currency?: string;
  paymentMethod: {
    type: 'CARD' | 'UPI' | 'NET_BANKING' | 'WALLET' | 'MOCK';
    last4?: string;
    brand?: string;
    upiId?: string;
    bankName?: string;
    walletProvider?: string;
  };
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
  organizationId: string;
}

/**
 * Payment verification input
 */
export interface VerifyPaymentInput {
  paymentId: string;
  gatewayPaymentId: string;
  gatewayOrderId?: string;
  gatewaySignature?: string;
  gatewayResponse?: Record<string, unknown>;
}

/**
 * Refund input
 */
export interface RefundInput {
  paymentId: string;
  amount: number;
  reason: string;
  initiatedBy: string;
}

/**
 * Payment Gateway Interface
 * Abstraction for different payment providers
 */
interface IPaymentGateway {
  createOrder(amount: number, currency: string, metadata: Record<string, unknown>): Promise<{
    orderId: string;
    paymentUrl?: string;
    clientSecret?: string;
  }>;
  verifyPayment(paymentId: string, signature: string): Promise<boolean>;
  processRefund(paymentId: string, amount: number): Promise<{ refundId: string; status: string }>;
}

/**
 * Mock Payment Gateway for development/testing
 */
class MockPaymentGateway implements IPaymentGateway {
  async createOrder(amount: number, currency: string, metadata: Record<string, unknown>) {
    // Simulate processing delay
    await new Promise((resolve) => setTimeout(resolve, 500));
    
    return {
      orderId: `mock_order_${uuidv4()}`,
      paymentUrl: `http://localhost:5000/mock-payment/${uuidv4()}`,
      clientSecret: `mock_secret_${uuidv4()}`,
    };
  }

  async verifyPayment(_paymentId: string, _signature: string) {
    // Always return true for mock
    return true;
  }

  async processRefund(paymentId: string, amount: number) {
    return {
      refundId: `mock_refund_${uuidv4()}`,
      status: 'PROCESSED',
    };
  }
}

/**
 * Payment Service Class
 */
export class PaymentService {
  private gateway: IPaymentGateway;

  constructor() {
    // Initialize appropriate gateway based on configuration
    this.gateway = this.initializeGateway();
  }

  private initializeGateway(): IPaymentGateway {
    switch (config.payment.gateway) {
      case 'stripe':
        // TODO: Implement Stripe gateway
        logger.warn('Stripe gateway not implemented, using mock');
        return new MockPaymentGateway();
      case 'razorpay':
        // TODO: Implement Razorpay gateway
        logger.warn('Razorpay gateway not implemented, using mock');
        return new MockPaymentGateway();
      default:
        return new MockPaymentGateway();
    }
  }

  /**
   * Initiate payment for a booking
   * Implements idempotency to prevent duplicate payments
   */
  async initiatePayment(input: InitiatePaymentInput): Promise<IPayment> {
    const {
      bookingId,
      customerId,
      amount,
      currency = 'INR',
      paymentMethod,
      idempotencyKey = uuidv4(),
      metadata,
      ip,
      userAgent,
      organizationId,
    } = input;

    // Check for existing payment with same idempotency key
    const existingPayment = await Payment.findByIdempotencyKey(idempotencyKey);
    if (existingPayment) {
      logger.info(`Returning existing payment for idempotency key: ${idempotencyKey}`);
      return existingPayment;
    }

    // Verify booking exists and is in correct state
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      throw new NotFoundError('Booking');
    }

    if (booking.status !== BOOKING_STATUS.PAYMENT_REQUESTED) {
      throw new BadRequestError('Booking is not awaiting payment');
    }

    // Verify amount matches booking total
    if (amount !== booking.pricing.dueAmount) {
      throw new BadRequestError(
        `Payment amount (${amount}) does not match due amount (${booking.pricing.dueAmount})`
      );
    }

    // Create order with payment gateway
    const gatewayOrder = await this.gateway.createOrder(amount, currency, {
      bookingId,
      bookingNumber: booking.bookingNumber,
      ...metadata,
    });

    // Generate payment number
    const paymentNumber = await Payment.generatePaymentNumber();

    // Create payment record
    const payment = new Payment({
      paymentNumber,
      bookingId,
      customerId,
      idempotencyKey,
      amount,
      currency,
      status: PAYMENT_STATUS.PENDING,
      gateway: config.payment.gateway.toUpperCase() as PaymentGateway,
      gatewayOrderId: gatewayOrder.orderId,
      paymentMethod,
      initiatedAt: new Date(),
      metadata,
      ipAddress: ip,
      userAgent,
      organizationId,
    });

    await payment.save();

    // Update booking status
    await booking.transitionTo(
      BOOKING_STATUS.PAYMENT_PENDING,
      new mongoose.Types.ObjectId(customerId),
      'CUSTOMER',
      'Payment initiated'
    );
    booking.paymentId = payment._id as mongoose.Types.ObjectId;
    await booking.save();

    logAuditEvent(AUDIT_ACTIONS.PAYMENT_INITIATED, customerId, {
      paymentId: payment._id.toString(),
      bookingId,
      amount,
      gateway: payment.gateway,
      ip,
    });

    eventEmitter.emit('payment:initiated', {
      paymentId: payment._id.toString(),
      bookingId,
      customerId,
      amount,
      currency,
      status: payment.status,
      gateway: payment.gateway,
    });

    logger.info(`Payment initiated: ${paymentNumber} for booking ${booking.bookingNumber}`);

    return payment;
  }

  /**
   * Verify and complete payment
   * Called after customer completes payment on gateway
   */
  async verifyAndCompletePayment(input: VerifyPaymentInput): Promise<IPayment> {
    const {
      paymentId,
      gatewayPaymentId,
      gatewayOrderId,
      gatewaySignature,
      gatewayResponse,
    } = input;

    return withTransaction(async (session) => {
      const payment = await Payment.findById(paymentId).session(session);
      
      if (!payment) {
        throw new NotFoundError('Payment');
      }

      if (payment.status === PAYMENT_STATUS.COMPLETED) {
        // Already completed, return existing
        return payment;
      }

      if (payment.status !== PAYMENT_STATUS.PENDING) {
        throw new PaymentError('Payment is not in pending state');
      }

      // Verify with gateway
      const isValid = await this.gateway.verifyPayment(
        gatewayPaymentId,
        gatewaySignature || ''
      );

      if (!isValid) {
        await payment.markAsFailed('VERIFICATION_FAILED', 'Gateway verification failed');
        throw new PaymentError('Payment verification failed');
      }

      // Mark as completed
      payment.gatewayPaymentId = gatewayPaymentId;
      payment.gatewaySignature = gatewaySignature;
      payment.gatewayResponse = gatewayResponse;
      await payment.markAsCompleted(gatewayResponse || {});

      // Update booking
      const booking = await Booking.findById(payment.bookingId).session(session);
      if (booking) {
        booking.pricing.paidAmount = payment.amount;
        booking.pricing.dueAmount = 0;
        await booking.save({ session });
      }

      logAuditEvent(AUDIT_ACTIONS.PAYMENT_COMPLETED, payment.customerId.toString(), {
        paymentId: payment._id.toString(),
        bookingId: payment.bookingId.toString(),
        amount: payment.amount,
        gatewayPaymentId,
      });

      eventEmitter.emit('payment:completed', {
        paymentId: payment._id.toString(),
        bookingId: payment.bookingId.toString(),
        customerId: payment.customerId.toString(),
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
        gateway: payment.gateway,
      });

      logger.info(`Payment completed: ${payment.paymentNumber}`);

      return payment;
    });
  }

  /**
   * Handle payment failure
   */
  async handlePaymentFailure(
    paymentId: string,
    errorCode: string,
    errorMessage: string
  ): Promise<IPayment> {
    const payment = await Payment.findById(paymentId);
    
    if (!payment) {
      throw new NotFoundError('Payment');
    }

    await payment.markAsFailed(errorCode, errorMessage);

    logAuditEvent(AUDIT_ACTIONS.PAYMENT_FAILED, payment.customerId.toString(), {
      paymentId: payment._id.toString(),
      bookingId: payment.bookingId.toString(),
      errorCode,
      errorMessage,
    });

    eventEmitter.emit('payment:failed', {
      paymentId: payment._id.toString(),
      bookingId: payment.bookingId.toString(),
      customerId: payment.customerId.toString(),
      amount: payment.amount,
      status: payment.status,
      errorCode,
      errorMessage,
    });

    logger.warn(`Payment failed: ${payment.paymentNumber} - ${errorMessage}`);

    return payment;
  }

  /**
   * Process refund
   */
  async processRefund(input: RefundInput): Promise<IPayment> {
    const { paymentId, amount, reason, initiatedBy } = input;

    const payment = await Payment.findById(paymentId);
    
    if (!payment) {
      throw new NotFoundError('Payment');
    }

    if (!payment.canRefund(amount)) {
      throw new PaymentError(
        `Cannot refund ${amount}. Maximum refundable: ${payment.getRefundableAmount()}`
      );
    }

    // Process refund with gateway
    const refundResult = await this.gateway.processRefund(
      payment.gatewayPaymentId || '',
      amount
    );

    // Add refund record
    await payment.addRefund({
      refundId: refundResult.refundId,
      amount,
      reason,
      initiatedBy: new mongoose.Types.ObjectId(initiatedBy),
      gatewayRefundId: refundResult.refundId,
    });

    // Update total refunded
    payment.totalRefunded += amount;
    
    // Update status if fully refunded
    if (payment.totalRefunded >= payment.amount) {
      payment.status = PAYMENT_STATUS.REFUNDED;
    } else {
      payment.status = PAYMENT_STATUS.PARTIALLY_REFUNDED;
    }

    await payment.save();

    logAuditEvent(AUDIT_ACTIONS.REFUND_INITIATED, initiatedBy, {
      paymentId: payment._id.toString(),
      bookingId: payment.bookingId.toString(),
      refundAmount: amount,
      reason,
    });

    eventEmitter.emit('payment:refunded', {
      paymentId: payment._id.toString(),
      bookingId: payment.bookingId.toString(),
      customerId: payment.customerId.toString(),
      refundAmount: amount,
      totalRefunded: payment.totalRefunded,
      status: payment.status,
    });

    logger.info(`Refund processed: ${amount} for payment ${payment.paymentNumber}`);

    return payment;
  }

  /**
   * Get payment by ID
   */
  async getPaymentById(paymentId: string): Promise<IPayment> {
    const payment = await Payment.findById(paymentId);
    
    if (!payment) {
      throw new NotFoundError('Payment');
    }

    return payment;
  }

  /**
   * Get payments for a booking
   */
  async getBookingPayments(bookingId: string): Promise<IPayment[]> {
    return Payment.find({ bookingId }).sort({ createdAt: -1 });
  }

  /**
   * Get customer's payment history
   */
  async getCustomerPayments(customerId: string): Promise<IPayment[]> {
    return Payment.find({ customerId }).sort({ createdAt: -1 });
  }
}

// Export singleton instance
export const paymentService = new PaymentService();
export default paymentService;
