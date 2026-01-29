/**
 * =================================================================
 * BANKQUET - BOOKING MODEL
 * =================================================================
 * Core booking schema with state machine, event tracking, and 
 * support for multiple hall bookings in a single transaction.
 * =================================================================
 */

import mongoose, { Document, Model, Schema, ClientSession } from 'mongoose';
import { 
  BOOKING_STATUS, 
  BookingStatus,
  BOOKING_STATE_TRANSITIONS,
  USER_ROLES
} from '../constants/index.js';
import { 
  baseSchemaOptions, 
  addSoftDelete, 
  addAuditFields,
  addCommonIndexes 
} from './base.schema.js';

/**
 * Booked hall item interface
 */
export interface IBookedHall {
  hallId: mongoose.Types.ObjectId;
  hallName: string;
  date: Date;
  timeSlot: {
    startTime: string;
    endTime: string;
    name: string;
  };
  guestCount: number;
  basePrice: number;
  additionalCharges: Array<{
    description: string;
    amount: number;
  }>;
  discount: number;
  subtotal: number;
}

/**
 * Document uploaded with booking
 */
export interface IBookingDocument {
  type: string;
  name: string;
  url: string;
  uploadedAt: Date;
  verifiedAt?: Date;
  verifiedBy?: mongoose.Types.ObjectId;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'CHANGE_REQUESTED';
  rejectionReason?: string;
  changeRequestReason?: string;
}

/**
 * State transition history entry
 */
export interface IStateTransition {
  fromState: BookingStatus;
  toState: BookingStatus;
  timestamp: Date;
  performedBy: mongoose.Types.ObjectId;
  performedByRole: string;
  reason?: string;
  notes?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Booking document interface
 */
export interface IBooking extends Document {
  bookingNumber: string;
  customerId: mongoose.Types.ObjectId;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  halls: IBookedHall[];
  eventType: string;
  eventName?: string;
  eventDescription?: string;
  specialRequests?: string;
  documents: IBookingDocument[];
  status: BookingStatus;
  stateHistory: IStateTransition[];
  currentAssignee?: {
    adminId: mongoose.Types.ObjectId;
    role: string;
    assignedAt: Date;
  };
  pricing: {
    subtotal: number;
    taxAmount: number;
    taxPercentage: number;
    totalAmount: number;
    paidAmount: number;
    dueAmount: number;
  };
  // Payment Request Details (set by Admin2)
  paymentRequest?: {
    requestedAmount: number;
    dueDate: Date;
    requestedAt: Date;
    requestedBy: mongoose.Types.ObjectId;
    note?: string;
    // Installment options
    installmentPlan?: {
      type: 'FULL' | 'TWO_PART' | 'THREE_PART' | 'CUSTOM';
      installments: Array<{
        installmentNumber: number;
        amount: number;
        dueDate: Date;
        status: 'PENDING' | 'PAID' | 'OVERDUE';
        paidAt?: Date;
        transactionId?: string;
      }>;
    };
    // Payment terms
    lateFeePercentage?: number;
    acceptedPaymentMethods?: string[];
    bankDetails?: {
      bankName: string;
      accountNumber: string;
      ifscCode: string;
      accountHolderName: string;
    };
  };
  paymentId?: mongoose.Types.ObjectId;
  invoiceId?: mongoose.Types.ObjectId;
  // Locking for concurrent access
  lockToken?: string;
  lockExpiresAt?: Date;
  lockedBy?: mongoose.Types.ObjectId;
  // Approval workflow
  admin1ApprovalAt?: Date;
  admin1ApprovedBy?: mongoose.Types.ObjectId;
  admin2ApprovalAt?: Date;
  admin2ApprovedBy?: mongoose.Types.ObjectId;
  admin3ApprovalAt?: Date;
  admin3ApprovedBy?: mongoose.Types.ObjectId;
  finalApprovalAt?: Date;
  rejectedAt?: Date;
  rejectedBy?: mongoose.Types.ObjectId;
  rejectionReason?: string;
  // Cancellation
  cancelledAt?: Date;
  cancelledBy?: mongoose.Types.ObjectId;
  cancellationReason?: string;
  // Multi-tenant
  organizationId: mongoose.Types.ObjectId;
  // Timestamps
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
  deletedAt?: Date;

  // Instance methods
  canTransitionTo(newStatus: BookingStatus): boolean;
  transitionTo(
    newStatus: BookingStatus,
    performedBy: mongoose.Types.ObjectId,
    performedByRole: string,
    reason?: string,
    session?: ClientSession
  ): Promise<void>;
  isTerminalState(): boolean;
  isEditable(): boolean;
  acquireLock(userId: mongoose.Types.ObjectId): Promise<boolean>;
  releaseLock(): Promise<void>;
}

/**
 * Booking model static methods
 */
export interface IBookingModel extends Model<IBooking> {
  generateBookingNumber(): Promise<string>;
  findByBookingNumber(bookingNumber: string): Promise<IBooking | null>;
  findByCustomer(customerId: string): Promise<IBooking[]>;
  findByStatus(status: BookingStatus): Promise<IBooking[]>;
  findPendingForAdmin(role: string): Promise<IBooking[]>;
}

/**
 * Booked hall subdocument schema
 */
const bookedHallSchema = new Schema<IBookedHall>(
  {
    hallId: {
      type: Schema.Types.ObjectId,
      ref: 'BanquetHall',
      required: true,
    },
    hallName: {
      type: String,
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    timeSlot: {
      startTime: { type: String, required: true },
      endTime: { type: String, required: true },
      name: { type: String, required: true },
    },
    guestCount: {
      type: Number,
      required: true,
      min: 1,
    },
    basePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    additionalCharges: [
      {
        description: { type: String, required: true },
        amount: { type: Number, required: true },
      },
    ],
    discount: {
      type: Number,
      default: 0,
      min: 0,
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

/**
 * Booking document subdocument schema
 */
const bookingDocumentSchema = new Schema<IBookingDocument>(
  {
    type: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    url: {
      type: String,
      required: true,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
    verifiedAt: Date,
    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    status: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'REJECTED', 'CHANGE_REQUESTED'],
      default: 'PENDING',
    },
    rejectionReason: String,
    changeRequestReason: String,
  },
  { _id: true }
);

/**
 * State transition history subdocument schema
 */
const stateTransitionSchema = new Schema<IStateTransition>(
  {
    fromState: {
      type: String,
      enum: Object.values(BOOKING_STATUS),
      required: true,
    },
    toState: {
      type: String,
      enum: Object.values(BOOKING_STATUS),
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    performedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    performedByRole: {
      type: String,
      required: true,
    },
    reason: String,
    notes: String,
    metadata: Schema.Types.Mixed,
  },
  { _id: true }
);

/**
 * Main Booking Schema
 */
const bookingSchema = new Schema<IBooking, IBookingModel>(
  {
    bookingNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    customerName: {
      type: String,
      required: true,
    },
    customerEmail: {
      type: String,
      required: true,
      lowercase: true,
    },
    customerPhone: {
      type: String,
      required: true,
    },
    halls: {
      type: [bookedHallSchema],
      required: true,
      validate: {
        validator: (v: IBookedHall[]) => v.length > 0,
        message: 'At least one hall must be booked',
      },
    },
    eventType: {
      type: String,
      required: true,
    },
    eventName: String,
    eventDescription: String,
    specialRequests: String,
    documents: [bookingDocumentSchema],
    status: {
      type: String,
      enum: Object.values(BOOKING_STATUS),
      default: BOOKING_STATUS.ACTION_PENDING,
      index: true,
    },
    stateHistory: [stateTransitionSchema],
    currentAssignee: {
      adminId: { type: Schema.Types.ObjectId, ref: 'User' },
      role: String,
      assignedAt: Date,
    },
    pricing: {
      subtotal: { type: Number, required: true, min: 0 },
      taxAmount: { type: Number, required: true, min: 0 },
      taxPercentage: { type: Number, required: true, min: 0 },
      totalAmount: { type: Number, required: true, min: 0 },
      paidAmount: { type: Number, default: 0, min: 0 },
      dueAmount: { type: Number, required: true, min: 0 },
    },
    // Payment Request Details (set by Admin2)
    paymentRequest: {
      requestedAmount: { type: Number, min: 0 },
      dueDate: Date,
      requestedAt: Date,
      requestedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      note: String,
      installmentPlan: {
        type: {
          type: String,
          enum: ['FULL', 'TWO_PART', 'THREE_PART', 'CUSTOM'],
        },
        installments: [{
          installmentNumber: { type: Number, required: true },
          amount: { type: Number, required: true, min: 0 },
          dueDate: { type: Date, required: true },
          status: {
            type: String,
            enum: ['PENDING', 'PAID', 'OVERDUE'],
            default: 'PENDING',
          },
          paidAt: Date,
          transactionId: String,
        }],
      },
      lateFeePercentage: { type: Number, default: 0 },
      acceptedPaymentMethods: [String],
      bankDetails: {
        bankName: String,
        accountNumber: String,
        ifscCode: String,
        accountHolderName: String,
      },
    },
    paymentId: {
      type: Schema.Types.ObjectId,
      ref: 'Payment',
    },
    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: 'Invoice',
    },
    // Locking fields
    lockToken: String,
    lockExpiresAt: Date,
    lockedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    // Approval workflow tracking
    admin1ApprovalAt: Date,
    admin1ApprovedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    admin2ApprovalAt: Date,
    admin2ApprovedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    admin3ApprovalAt: Date,
    admin3ApprovedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    finalApprovalAt: Date,
    rejectedAt: Date,
    rejectedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    rejectionReason: String,
    // Cancellation
    cancelledAt: Date,
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    cancellationReason: String,
    // Multi-tenant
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
addSoftDelete(bookingSchema);
addAuditFields(bookingSchema);
addCommonIndexes(bookingSchema);

// Compound indexes for common queries
bookingSchema.index({ customerId: 1, status: 1 });
bookingSchema.index({ status: 1, createdAt: -1 });
bookingSchema.index({ organizationId: 1, status: 1 });
bookingSchema.index({ 'halls.hallId': 1, 'halls.date': 1 });
bookingSchema.index({ 'currentAssignee.adminId': 1, status: 1 });

/**
 * Check if transition to new status is valid
 */
bookingSchema.methods['canTransitionTo'] = function (
  newStatus: BookingStatus
): boolean {
  const validTransitions = BOOKING_STATE_TRANSITIONS[this.status];
  return validTransitions.includes(newStatus);
};

/**
 * Perform state transition with validation and history logging
 */
bookingSchema.methods['transitionTo'] = async function (
  newStatus: BookingStatus,
  performedBy: mongoose.Types.ObjectId,
  performedByRole: string,
  reason?: string,
  session?: ClientSession
): Promise<void> {
  // Validate transition
  if (!this.canTransitionTo(newStatus)) {
    throw new Error(
      `Invalid state transition from ${this.status} to ${newStatus}`
    );
  }

  const fromState = this.status;

  // Record state transition
  this.stateHistory.push({
    fromState,
    toState: newStatus,
    timestamp: new Date(),
    performedBy,
    performedByRole,
    reason,
  });

  // Update status
  this.status = newStatus;

  // Update approval tracking based on role and new status
  if (performedByRole === USER_ROLES.ADMIN_1 && newStatus === BOOKING_STATUS.DOC_APPROVED) {
    this.admin1ApprovalAt = new Date();
    this.admin1ApprovedBy = performedBy;
  } else if (performedByRole === USER_ROLES.ADMIN_2 && newStatus === BOOKING_STATUS.PAYMENT_VERIFIED) {
    this.admin2ApprovalAt = new Date();
    this.admin2ApprovedBy = performedBy;
  } else if (performedByRole === USER_ROLES.ADMIN_3) {
    this.admin3ApprovalAt = new Date();
    this.admin3ApprovedBy = performedBy;
    if (newStatus === BOOKING_STATUS.FINAL_APPROVED) {
      this.finalApprovalAt = new Date();
    } else if (newStatus === BOOKING_STATUS.FINAL_REJECTED) {
      this.rejectedAt = new Date();
      this.rejectedBy = performedBy;
      this.rejectionReason = reason;
    }
  }

  // Save with optional session for transactions
  await this.save(session ? { session } : undefined);
};

/**
 * Check if booking is in terminal state
 */
bookingSchema.methods['isTerminalState'] = function (): boolean {
  const terminalStates: BookingStatus[] = [
    BOOKING_STATUS.DOCUMENT_REJECTED,
    BOOKING_STATUS.FINAL_APPROVED,
    BOOKING_STATUS.FINAL_REJECTED,
  ];
  return terminalStates.includes(this.status);
};

/**
 * Check if booking can be edited by customer
 */
bookingSchema.methods['isEditable'] = function (): boolean {
  const editableStates: BookingStatus[] = [
    BOOKING_STATUS.ACTION_PENDING,
    BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED,
  ];
  return editableStates.includes(this.status);
};

/**
 * Acquire lock for concurrent access control
 */
bookingSchema.methods['acquireLock'] = async function (
  userId: mongoose.Types.ObjectId
): Promise<boolean> {
  const LOCK_DURATION = 5 * 60 * 1000; // 5 minutes
  const now = new Date();

  // Check if already locked by another user
  if (this.lockExpiresAt && this.lockExpiresAt > now && 
      this.lockedBy && !this.lockedBy.equals(userId)) {
    return false;
  }

  // Acquire or renew lock
  this.lockToken = new mongoose.Types.ObjectId().toString();
  this.lockExpiresAt = new Date(now.getTime() + LOCK_DURATION);
  this.lockedBy = userId;

  await this.save();
  return true;
};

/**
 * Release lock
 */
bookingSchema.methods['releaseLock'] = async function (): Promise<void> {
  this.lockToken = undefined;
  this.lockExpiresAt = undefined;
  this.lockedBy = undefined;
  await this.save();
};

/**
 * Generate unique booking number
 */
bookingSchema.statics['generateBookingNumber'] = async function (): Promise<string> {
  const date = new Date();
  const year = date.getFullYear().toString().slice(-2);
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  
  // Find today's booking count
  const startOfDay = new Date(date.setHours(0, 0, 0, 0));
  const endOfDay = new Date(date.setHours(23, 59, 59, 999));
  
  const count = await this.countDocuments({
    createdAt: { $gte: startOfDay, $lte: endOfDay },
  });

  const sequence = (count + 1).toString().padStart(4, '0');
  return `BKQ${year}${month}${day}${sequence}`;
};

/**
 * Find by booking number
 */
bookingSchema.statics['findByBookingNumber'] = function (
  bookingNumber: string
): Promise<IBooking | null> {
  return this.findOne({ bookingNumber });
};

/**
 * Find bookings by customer
 */
bookingSchema.statics['findByCustomer'] = function (
  customerId: string
): Promise<IBooking[]> {
  return this.find({ customerId }).sort({ createdAt: -1 });
};

/**
 * Find bookings by status
 */
bookingSchema.statics['findByStatus'] = function (
  status: BookingStatus
): Promise<IBooking[]> {
  return this.find({ status }).sort({ createdAt: -1 });
};

/**
 * Find pending bookings for specific admin role
 */
bookingSchema.statics['findPendingForAdmin'] = function (
  role: string
): Promise<IBooking[]> {
  let statusFilter: BookingStatus[];

  switch (role) {
    case USER_ROLES.ADMIN_1:
      statusFilter = [
        BOOKING_STATUS.ACTION_PENDING,
        BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED,
      ];
      break;
    case USER_ROLES.ADMIN_2:
      statusFilter = [
        BOOKING_STATUS.DOC_APPROVED,
        BOOKING_STATUS.PAYMENT_REQUESTED,
        BOOKING_STATUS.PAYMENT_PENDING,
      ];
      break;
    case USER_ROLES.ADMIN_3:
      statusFilter = [BOOKING_STATUS.PAYMENT_VERIFIED];
      break;
    default:
      statusFilter = [];
  }

  return this.find({ status: { $in: statusFilter } }).sort({ createdAt: -1 });
};

export const Booking = mongoose.model<IBooking, IBookingModel>(
  'Booking',
  bookingSchema
);
export default Booking;
