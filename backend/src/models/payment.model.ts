/**
 * =================================================================
 * BANKQUET - PAYMENT MODEL
 * =================================================================
 * Payment schema with idempotency, refund tracking, and gateway support.
 * Designed for Stripe/Razorpay integration with mock fallback.
 * =================================================================
 */

import mongoose, { Document, Model, Schema } from 'mongoose';
import { 
  PAYMENT_STATUS, 
  PaymentStatus,
  PAYMENT_GATEWAY,
  PaymentGateway
} from '../constants/index.js';
import { 
  baseSchemaOptions, 
  addSoftDelete, 
  addAuditFields,
  addCommonIndexes 
} from './base.schema.js';

/**
 * Refund entry interface
 */
export interface IRefund {
  refundId: string;
  amount: number;
  reason: string;
  status: 'PENDING' | 'PROCESSED' | 'FAILED';
  processedAt?: Date;
  gatewayRefundId?: string;
  failureReason?: string;
  initiatedBy: mongoose.Types.ObjectId;
}

/**
 * Payment document interface
 */
export interface IPayment extends Document {
  paymentNumber: string;
  bookingId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  // Idempotency key to prevent duplicate payments
  idempotencyKey: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  gateway: PaymentGateway;
  // Gateway-specific data
  gatewayPaymentId?: string;
  gatewayOrderId?: string;
  gatewaySignature?: string;
  gatewayResponse?: Record<string, unknown>;
  // Payment method details (masked/tokenized)
  paymentMethod: {
    type: 'CARD' | 'UPI' | 'NET_BANKING' | 'WALLET' | 'MOCK';
    last4?: string;
    brand?: string;
    upiId?: string;
    bankName?: string;
    walletProvider?: string;
  };
  // Timestamps
  initiatedAt: Date;
  completedAt?: Date;
  failedAt?: Date;
  // Failure handling
  failureCode?: string;
  failureMessage?: string;
  retryCount: number;
  // Refunds
  refunds: IRefund[];
  totalRefunded: number;
  // Metadata
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  // Multi-tenant
  organizationId: mongoose.Types.ObjectId;
  // Timestamps
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;

  // Instance methods
  canRefund(amount: number): boolean;
  getRefundableAmount(): number;
  markAsCompleted(gatewayResponse: Record<string, unknown>): Promise<void>;
  markAsFailed(code: string, message: string): Promise<void>;
  addRefund(refund: Omit<IRefund, 'status'>): Promise<void>;
}

/**
 * Payment model static methods
 */
export interface IPaymentModel extends Model<IPayment> {
  findByIdempotencyKey(key: string): Promise<IPayment | null>;
  findByGatewayPaymentId(gatewayPaymentId: string): Promise<IPayment | null>;
  generatePaymentNumber(): Promise<string>;
}

/**
 * Refund subdocument schema
 */
const refundSchema = new Schema<IRefund>(
  {
    refundId: {
      type: String,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    reason: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'PROCESSED', 'FAILED'],
      default: 'PENDING',
    },
    processedAt: Date,
    gatewayRefundId: String,
    failureReason: String,
    initiatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { _id: true }
);

/**
 * Main Payment Schema
 */
const paymentSchema = new Schema<IPayment, IPaymentModel>(
  {
    paymentNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      required: true,
      default: 'INR',
      uppercase: true,
    },
    status: {
      type: String,
      enum: Object.values(PAYMENT_STATUS),
      default: PAYMENT_STATUS.PENDING,
      index: true,
    },
    gateway: {
      type: String,
      enum: Object.values(PAYMENT_GATEWAY),
      required: true,
    },
    gatewayPaymentId: {
      type: String,
      sparse: true,
      index: true,
    },
    gatewayOrderId: String,
    gatewaySignature: String,
    gatewayResponse: Schema.Types.Mixed,
    paymentMethod: {
      type: {
        type: String,
        enum: ['CARD', 'UPI', 'NET_BANKING', 'WALLET', 'MOCK'],
        required: true,
      },
      last4: String,
      brand: String,
      upiId: String,
      bankName: String,
      walletProvider: String,
    },
    initiatedAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: Date,
    failedAt: Date,
    failureCode: String,
    failureMessage: String,
    retryCount: {
      type: Number,
      default: 0,
    },
    refunds: [refundSchema],
    totalRefunded: {
      type: Number,
      default: 0,
      min: 0,
    },
    metadata: Schema.Types.Mixed,
    ipAddress: String,
    userAgent: String,
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
  },
  baseSchemaOptions
);

// Apply schema enhancements
addSoftDelete(paymentSchema);
addAuditFields(paymentSchema);
addCommonIndexes(paymentSchema);

// Compound indexes
paymentSchema.index({ bookingId: 1, status: 1 });
paymentSchema.index({ customerId: 1, createdAt: -1 });
paymentSchema.index({ gateway: 1, status: 1 });
paymentSchema.index({ organizationId: 1, createdAt: -1 });

/**
 * Check if refund is possible
 */
paymentSchema.methods['canRefund'] = function (amount: number): boolean {
  if (this.status !== PAYMENT_STATUS.COMPLETED) {
    return false;
  }
  return amount <= this.getRefundableAmount();
};

/**
 * Get refundable amount
 */
paymentSchema.methods['getRefundableAmount'] = function (): number {
  return this.amount - this.totalRefunded;
};

/**
 * Mark payment as completed
 */
paymentSchema.methods['markAsCompleted'] = async function (
  gatewayResponse: Record<string, unknown>
): Promise<void> {
  this.status = PAYMENT_STATUS.COMPLETED;
  this.completedAt = new Date();
  this.gatewayResponse = gatewayResponse;
  await this.save();
};

/**
 * Mark payment as failed
 */
paymentSchema.methods['markAsFailed'] = async function (
  code: string,
  message: string
): Promise<void> {
  this.status = PAYMENT_STATUS.FAILED;
  this.failedAt = new Date();
  this.failureCode = code;
  this.failureMessage = message;
  this.retryCount += 1;
  await this.save();
};

/**
 * Add refund to payment
 */
paymentSchema.methods['addRefund'] = async function (
  refund: Omit<IRefund, 'status'>
): Promise<void> {
  if (!this.canRefund(refund.amount)) {
    throw new Error('Refund amount exceeds refundable amount');
  }

  this.refunds.push({
    ...refund,
    status: 'PENDING',
  });
  await this.save();
};

/**
 * Find by idempotency key
 */
paymentSchema.statics['findByIdempotencyKey'] = function (
  key: string
): Promise<IPayment | null> {
  return this.findOne({ idempotencyKey: key });
};

/**
 * Find by gateway payment ID
 */
paymentSchema.statics['findByGatewayPaymentId'] = function (
  gatewayPaymentId: string
): Promise<IPayment | null> {
  return this.findOne({ gatewayPaymentId });
};

/**
 * Generate unique payment number
 */
paymentSchema.statics['generatePaymentNumber'] = async function (): Promise<string> {
  const date = new Date();
  const timestamp = date.getTime().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `PAY${timestamp}${random}`;
};

export const Payment = mongoose.model<IPayment, IPaymentModel>(
  'Payment',
  paymentSchema
);
export default Payment;
