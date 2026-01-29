/**
 * =================================================================
 * BANKQUET - BOOKING SERVICE
 * =================================================================
 * Core booking engine with state machine, conflict detection,
 * and atomic multi-hall booking support.
 * =================================================================
 */

import mongoose, { ClientSession } from 'mongoose';
import { 
  Booking, 
  IBooking, 
  BanquetHall, 
  HallAvailability,
  User,
  IBookedHall 
} from '../models/index.js';
import { withTransaction } from '../config/database.js';
import {
  BookingError,
  InvalidStateTransitionError,
  HallNotAvailableError,
  NotFoundError,
  ForbiddenError,
  BadRequestError,
} from '../utils/errors.js';
import {
  BOOKING_STATUS,
  BookingStatus,
  BOOKING_STATE_TRANSITIONS,
  USER_ROLES,
  AUDIT_ACTIONS,
  UserRole,
} from '../constants/index.js';
import { logger, logAuditEvent } from '../utils/logger.js';
import { eventEmitter } from '../events/index.js';

/**
 * Helper to get session options only when session exists
 */
const sessionOpts = (session: ClientSession | null) => 
  session ? { session } : {};

/**
 * Helper to apply session to query only when session exists
 */
const withSession = <T extends { session: (s: ClientSession) => T }>(query: T, session: ClientSession | null): T => {
  return session ? query.session(session) : query;
};

/**
 * Hall booking item input
 */
export interface BookingHallInput {
  hallId: string;
  date: Date;
  timeSlot: {
    startTime: string;
    endTime: string;
    name: string;
  };
  guestCount: number;
}

/**
 * Create booking input
 */
export interface CreateBookingInput {
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  halls: BookingHallInput[];
  eventType: string;
  eventName?: string;
  eventDescription?: string;
  specialRequests?: string;
  organizationId: string;
}

/**
 * Booking filter options
 */
export interface BookingFilters {
  status?: BookingStatus | BookingStatus[];
  customerId?: string;
  hallId?: string;
  organizationId?: string;
  dateFrom?: Date;
  dateTo?: Date;
  assigneeId?: string;
}

/**
 * Booking Service Class
 * Handles all booking-related operations
 */
export class BookingService {
  /**
   * Create a new booking with multiple halls
   * Uses MongoDB transactions for atomicity
   */
  async createBooking(input: CreateBookingInput, ip: string = 'unknown'): Promise<IBooking> {
    return withTransaction(async (session: ClientSession | null) => {
      const {
        customerId,
        customerName,
        customerEmail,
        customerPhone,
        halls,
        eventType,
        eventName,
        eventDescription,
        specialRequests,
        organizationId,
      } = input;

      // Step 1: Verify all halls exist and are active
      const hallIds = halls.map((h) => h.hallId);
      const banquetHalls = await withSession(BanquetHall.find({
        _id: { $in: hallIds },
        isActive: true,
        organizationId,
      }), session);

      if (banquetHalls.length !== hallIds.length) {
        throw new NotFoundError('One or more halls not found or inactive');
      }

      // Step 2: Check availability and lock all slots atomically
      const bookedHalls: IBookedHall[] = [];
      
      for (const hallInput of halls) {
        const hall = banquetHalls.find((h) => h._id.toString() === hallInput.hallId);
        if (!hall) continue;

        // Check availability
        let availability = await withSession(HallAvailability.findOne({
          hallId: hallInput.hallId,
          date: hallInput.date,
          'timeSlot.name': hallInput.timeSlot.name,
        }), session);

        // Create availability record if doesn't exist
        if (!availability) {
          availability = new HallAvailability({
            hallId: hallInput.hallId,
            date: hallInput.date,
            timeSlot: hallInput.timeSlot,
            status: 'AVAILABLE',
            organizationId,
          });
          await availability.save(sessionOpts(session));
        }

        if (!availability.isAvailable()) {
          throw new HallNotAvailableError(
            hallInput.hallId,
            hallInput.date.toISOString(),
            hallInput.timeSlot.name
          );
        }

        // Lock the slot
        const lock = await availability.acquireLock(
          new mongoose.Types.ObjectId(customerId)
        );
        
        if (!lock) {
          throw new HallNotAvailableError(
            hallInput.hallId,
            hallInput.date.toISOString(),
            hallInput.timeSlot.name
          );
        }

        // Calculate pricing
        const basePrice = hall.pricing.basePrice;
        const perPersonPrice = hall.pricing.perPersonPrice || 0;
        const guestCharge = perPersonPrice * hallInput.guestCount;
        const subtotal = basePrice + guestCharge;

        bookedHalls.push({
          hallId: new mongoose.Types.ObjectId(hallInput.hallId),
          hallName: hall.name,
          date: hallInput.date,
          timeSlot: hallInput.timeSlot,
          guestCount: hallInput.guestCount,
          basePrice,
          additionalCharges: guestCharge > 0 ? [{ description: 'Per person charge', amount: guestCharge }] : [],
          discount: 0,
          subtotal,
        });
      }

      // Step 3: Calculate total pricing
      const subtotal = bookedHalls.reduce((sum, h) => sum + h.subtotal, 0);
      const taxPercentage = banquetHalls[0]?.pricing.taxPercentage || 18;
      const taxAmount = (subtotal * taxPercentage) / 100;
      const totalAmount = subtotal + taxAmount;

      // Step 4: Generate booking number and create booking
      const bookingNumber = await Booking.generateBookingNumber();

      const booking = new Booking({
        bookingNumber,
        customerId,
        customerName,
        customerEmail,
        customerPhone,
        halls: bookedHalls,
        eventType,
        eventName,
        eventDescription,
        specialRequests,
        status: BOOKING_STATUS.ACTION_PENDING,
        stateHistory: [
          {
            fromState: BOOKING_STATUS.ACTION_PENDING,
            toState: BOOKING_STATUS.ACTION_PENDING,
            timestamp: new Date(),
            performedBy: new mongoose.Types.ObjectId(customerId),
            performedByRole: USER_ROLES.CUSTOMER,
            reason: 'Booking created',
          },
        ],
        pricing: {
          subtotal,
          taxAmount,
          taxPercentage,
          totalAmount,
          paidAmount: 0,
          dueAmount: totalAmount,
        },
        organizationId,
      });

      await booking.save(sessionOpts(session));

      // Step 5: Update availability records with booking reference
      for (const hallInput of halls) {
        await HallAvailability.updateOne(
          {
            hallId: hallInput.hallId,
            date: hallInput.date,
            'timeSlot.name': hallInput.timeSlot.name,
          },
          {
            $set: {
              'lock.bookingId': booking._id,
            },
          },
          sessionOpts(session)
        );
      }

      // Log audit event
      logAuditEvent(AUDIT_ACTIONS.BOOKING_CREATED, customerId, {
        bookingId: booking._id.toString(),
        bookingNumber,
        hallCount: halls.length,
        totalAmount,
        ip,
      });

      // Emit event for notifications
      eventEmitter.emit('booking:created', {
        bookingId: booking._id.toString(),
        bookingNumber,
        customerId,
        status: booking.status,
        halls: bookedHalls.map((h) => ({
          hallId: h.hallId.toString(),
          hallName: h.hallName,
          date: h.date.toISOString(),
          timeSlot: h.timeSlot.name,
        })),
      });

      logger.info(`Booking created: ${bookingNumber} for customer ${customerId}`);

      return booking;
    });
  }

  /**
   * Get booking by ID
   */
  async getBookingById(bookingId: string): Promise<IBooking> {
    const booking = await Booking.findById(bookingId)
      .populate('customerId', 'firstName lastName email phone')
      .populate('halls.hallId', 'name images');

    if (!booking) {
      throw new NotFoundError('Booking');
    }

    return booking;
  }

  /**
   * Get booking by booking number
   */
  async getBookingByNumber(bookingNumber: string): Promise<IBooking> {
    const booking = await Booking.findByBookingNumber(bookingNumber);

    if (!booking) {
      throw new NotFoundError('Booking');
    }

    return booking;
  }

  /**
   * Get customer's bookings
   */
  async getCustomerBookings(
    customerId: string,
    filters?: { status?: BookingStatus[] }
  ): Promise<IBooking[]> {
    const query: Record<string, unknown> = { customerId };

    if (filters?.status && filters.status.length > 0) {
      query['status'] = { $in: filters.status };
    }

    return Booking.find(query)
      .sort({ createdAt: -1 })
      .populate('halls.hallId', 'name images');
  }

  /**
   * Get bookings for admin by their role
   */
  async getAdminBookings(adminRole: UserRole, organizationId?: string): Promise<IBooking[]> {
    return Booking.findPendingForAdmin(adminRole);
  }

  /**
   * Transition booking to new state
   * Validates state machine rules
   */
  async transitionBookingState(
    bookingId: string,
    newStatus: BookingStatus,
    performedBy: string,
    performedByRole: UserRole,
    reason?: string,
    ip: string = 'unknown'
  ): Promise<IBooking> {
    return withTransaction(async (session: ClientSession | null) => {
      const query = Booking.findById(bookingId);
      const booking = session ? await query.session(session) : await query;

      if (!booking) {
        throw new NotFoundError('Booking');
      }

      // Validate transition
      if (!booking.canTransitionTo(newStatus)) {
        throw new InvalidStateTransitionError(booking.status, newStatus);
      }

      const previousStatus = booking.status;

      // Perform transition
      await booking.transitionTo(
        newStatus,
        new mongoose.Types.ObjectId(performedBy),
        performedByRole,
        reason,
        session
      );

      // Handle terminal states
      if (newStatus === BOOKING_STATUS.FINAL_APPROVED) {
        // Mark halls as permanently booked
        for (const hall of booking.halls) {
          const updateOpts = session ? { session } : {};
          await HallAvailability.updateOne(
            {
              hallId: hall.hallId,
              date: hall.date,
              'timeSlot.name': hall.timeSlot.name,
            },
            {
              $set: {
                status: 'BOOKED',
                bookingId: booking._id,
                bookingNumber: booking.bookingNumber,
              },
              $unset: { lock: 1 },
            },
            updateOpts
          );
        }
      } else if (
        newStatus === BOOKING_STATUS.FINAL_REJECTED ||
        newStatus === BOOKING_STATUS.DOCUMENT_REJECTED
      ) {
        // Release hall locks
        for (const hall of booking.halls) {
          const updateOpts = session ? { session } : {};
          await HallAvailability.updateOne(
            {
              hallId: hall.hallId,
              date: hall.date,
              'timeSlot.name': hall.timeSlot.name,
            },
            {
              $set: { status: 'AVAILABLE' },
              $unset: { lock: 1, bookingId: 1, bookingNumber: 1 },
            },
            updateOpts
          );
        }
      }

      // Log audit event
      logAuditEvent(AUDIT_ACTIONS.BOOKING_STATUS_CHANGED, performedBy, {
        bookingId: booking._id.toString(),
        bookingNumber: booking.bookingNumber,
        previousStatus,
        newStatus,
        reason,
        ip,
      });

      // Emit event
      eventEmitter.emit('booking:status_changed', {
        bookingId: booking._id.toString(),
        bookingNumber: booking.bookingNumber,
        customerId: booking.customerId.toString(),
        previousStatus,
        status: newStatus,
        performedBy,
        performedByRole,
      });

      logger.info(
        `Booking ${booking.bookingNumber} transitioned from ${previousStatus} to ${newStatus}`
      );

      return booking;
    });
  }

  /**
   * Admin1: Approve documents and forward to Admin2
   */
  async approveDocuments(
    bookingId: string,
    adminId: string,
    notes?: string,
    ip: string = 'unknown'
  ): Promise<IBooking> {
    const booking = await this.transitionBookingState(
      bookingId,
      BOOKING_STATUS.DOC_APPROVED,
      adminId,
      USER_ROLES.ADMIN_1,
      notes,
      ip
    );

    // Assign to Admin2 queue
    booking.currentAssignee = {
      adminId: new mongoose.Types.ObjectId(adminId),
      role: USER_ROLES.ADMIN_2,
      assignedAt: new Date(),
    };
    await booking.save();

    return booking;
  }

  /**
   * Admin1: Request document changes
   */
  async requestDocumentChanges(
    bookingId: string,
    adminId: string,
    changeRequests: string[],
    ip: string = 'unknown'
  ): Promise<IBooking> {
    const booking = await this.transitionBookingState(
      bookingId,
      BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED,
      adminId,
      USER_ROLES.ADMIN_1,
      changeRequests.join('; '),
      ip
    );

    logAuditEvent(AUDIT_ACTIONS.DOCUMENT_CHANGE_REQUESTED, adminId, {
      bookingId,
      changeRequests,
      ip,
    });

    return booking;
  }

  /**
   * Admin1: Reject documents
   */
  async rejectDocuments(
    bookingId: string,
    adminId: string,
    reason: string,
    ip: string = 'unknown'
  ): Promise<IBooking> {
    const booking = await this.transitionBookingState(
      bookingId,
      BOOKING_STATUS.DOCUMENT_REJECTED,
      adminId,
      USER_ROLES.ADMIN_1,
      reason,
      ip
    );

    logAuditEvent(AUDIT_ACTIONS.DOCUMENT_REJECTED, adminId, {
      bookingId,
      reason,
      ip,
    });

    return booking;
  }

  /**
   * Admin2: Request payment from customer
   */
  async requestPayment(
    bookingId: string,
    adminId: string,
    paymentDetails: {
      amount: number;
      dueDate: Date;
      note?: string;
      installmentType?: 'FULL' | 'TWO_PART' | 'THREE_PART' | 'CUSTOM';
      customInstallments?: Array<{ amount: number; dueDate: Date }>;
      lateFeePercentage?: number;
      acceptedPaymentMethods?: string[];
      bankDetails?: {
        bankName: string;
        accountNumber: string;
        ifscCode: string;
        accountHolderName: string;
      };
    },
    ip: string = 'unknown'
  ): Promise<IBooking> {
    const booking = await this.transitionBookingState(
      bookingId,
      BOOKING_STATUS.PAYMENT_REQUESTED,
      adminId,
      USER_ROLES.ADMIN_2,
      paymentDetails.note || 'Payment requested',
      ip
    );

    // Build installment plan based on type
    let installments: Array<{
      installmentNumber: number;
      amount: number;
      dueDate: Date;
      status: 'PENDING' | 'PAID' | 'OVERDUE';
    }> = [];

    const totalAmount = paymentDetails.amount;
    const primaryDueDate = new Date(paymentDetails.dueDate);

    switch (paymentDetails.installmentType) {
      case 'TWO_PART':
        // 50% now, 50% before event
        installments = [
          {
            installmentNumber: 1,
            amount: Math.ceil(totalAmount * 0.5),
            dueDate: primaryDueDate,
            status: 'PENDING',
          },
          {
            installmentNumber: 2,
            amount: Math.floor(totalAmount * 0.5),
            dueDate: new Date(primaryDueDate.getTime() + 15 * 24 * 60 * 60 * 1000), // 15 days later
            status: 'PENDING',
          },
        ];
        break;
      case 'THREE_PART':
        // 40% booking, 30% midway, 30% before event
        installments = [
          {
            installmentNumber: 1,
            amount: Math.ceil(totalAmount * 0.4),
            dueDate: primaryDueDate,
            status: 'PENDING',
          },
          {
            installmentNumber: 2,
            amount: Math.ceil(totalAmount * 0.3),
            dueDate: new Date(primaryDueDate.getTime() + 10 * 24 * 60 * 60 * 1000),
            status: 'PENDING',
          },
          {
            installmentNumber: 3,
            amount: Math.floor(totalAmount * 0.3),
            dueDate: new Date(primaryDueDate.getTime() + 20 * 24 * 60 * 60 * 1000),
            status: 'PENDING',
          },
        ];
        break;
      case 'CUSTOM':
        if (paymentDetails.customInstallments) {
          installments = paymentDetails.customInstallments.map((inst, idx) => ({
            installmentNumber: idx + 1,
            amount: inst.amount,
            dueDate: new Date(inst.dueDate),
            status: 'PENDING' as const,
          }));
        }
        break;
      case 'FULL':
      default:
        installments = [
          {
            installmentNumber: 1,
            amount: totalAmount,
            dueDate: primaryDueDate,
            status: 'PENDING',
          },
        ];
        break;
    }

    // Update booking with payment request details
    const paymentRequestData: any = {
      requestedAmount: totalAmount,
      dueDate: primaryDueDate,
      requestedAt: new Date(),
      requestedBy: new mongoose.Types.ObjectId(adminId),
      installmentPlan: {
        type: paymentDetails.installmentType || 'FULL',
        installments,
      },
      lateFeePercentage: paymentDetails.lateFeePercentage || 2,
      acceptedPaymentMethods: paymentDetails.acceptedPaymentMethods || ['UPI', 'CREDIT_CARD', 'DEBIT_CARD', 'NET_BANKING', 'BANK_TRANSFER'],
    };

    // Only add optional fields if they have values
    if (paymentDetails.note) {
      paymentRequestData.note = paymentDetails.note;
    }
    if (paymentDetails.bankDetails) {
      paymentRequestData.bankDetails = paymentDetails.bankDetails;
    }

    booking.paymentRequest = paymentRequestData;

    await booking.save();

    logAuditEvent(AUDIT_ACTIONS.PAYMENT_REQUESTED, adminId, {
      bookingId,
      amount: booking.pricing.totalAmount,
      installmentType: paymentDetails.installmentType || 'FULL',
      ip,
    });

    return booking;
  }

  /**
   * Admin2: Verify payment and forward to Admin3
   */
  async verifyPayment(
    bookingId: string,
    adminId: string,
    ip: string = 'unknown'
  ): Promise<IBooking> {
    const booking = await this.transitionBookingState(
      bookingId,
      BOOKING_STATUS.PAYMENT_VERIFIED,
      adminId,
      USER_ROLES.ADMIN_2,
      'Payment verified',
      ip
    );

    // Assign to Admin3 queue
    booking.currentAssignee = {
      adminId: new mongoose.Types.ObjectId(adminId),
      role: USER_ROLES.ADMIN_3,
      assignedAt: new Date(),
    };
    await booking.save();

    logAuditEvent(AUDIT_ACTIONS.PAYMENT_VERIFIED, adminId, {
      bookingId,
      ip,
    });

    return booking;
  }

  /**
   * Admin3: Final approval
   */
  async finalApprove(
    bookingId: string,
    adminId: string,
    ip: string = 'unknown'
  ): Promise<IBooking> {
    const booking = await this.transitionBookingState(
      bookingId,
      BOOKING_STATUS.FINAL_APPROVED,
      adminId,
      USER_ROLES.ADMIN_3,
      'Booking approved',
      ip
    );

    logAuditEvent(AUDIT_ACTIONS.BOOKING_FINAL_APPROVED, adminId, {
      bookingId,
      bookingNumber: booking.bookingNumber,
      ip,
    });

    return booking;
  }

  /**
   * Admin3: Final rejection
   */
  async finalReject(
    bookingId: string,
    adminId: string,
    reason: string,
    ip: string = 'unknown'
  ): Promise<IBooking> {
    const booking = await this.transitionBookingState(
      bookingId,
      BOOKING_STATUS.FINAL_REJECTED,
      adminId,
      USER_ROLES.ADMIN_3,
      reason,
      ip
    );

    logAuditEvent(AUDIT_ACTIONS.BOOKING_FINAL_REJECTED, adminId, {
      bookingId,
      bookingNumber: booking.bookingNumber,
      reason,
      ip,
    });

    return booking;
  }

  /**
   * Cancel booking (customer can cancel before final approval)
   */
  async cancelBooking(
    bookingId: string,
    userId: string,
    userRole: UserRole,
    reason: string,
    ip: string = 'unknown'
  ): Promise<IBooking> {
    return withTransaction(async (session: ClientSession) => {
      const booking = await Booking.findById(bookingId).session(session);

      if (!booking) {
        throw new NotFoundError('Booking');
      }

      // Check if cancellation is allowed
      const cancellableStates: BookingStatus[] = [
        BOOKING_STATUS.ACTION_PENDING,
        BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED,
        BOOKING_STATUS.DOC_APPROVED,
        BOOKING_STATUS.PAYMENT_REQUESTED,
      ];

      if (!cancellableStates.includes(booking.status)) {
        throw new BookingError(
          'Booking cannot be cancelled in its current state',
          undefined,
          { currentStatus: booking.status }
        );
      }

      // Verify ownership for customers
      if (userRole === USER_ROLES.CUSTOMER && booking.customerId.toString() !== userId) {
        throw new ForbiddenError('You can only cancel your own bookings');
      }

      // Update booking
      booking.cancelledAt = new Date();
      booking.cancelledBy = new mongoose.Types.ObjectId(userId);
      booking.cancellationReason = reason;
      booking.status = BOOKING_STATUS.FINAL_REJECTED;
      
      booking.stateHistory.push({
        fromState: booking.status,
        toState: BOOKING_STATUS.FINAL_REJECTED,
        timestamp: new Date(),
        performedBy: new mongoose.Types.ObjectId(userId),
        performedByRole: userRole,
        reason: `Cancelled: ${reason}`,
      });

      await booking.save({ session });

      // Release hall locks
      for (const hall of booking.halls) {
        await HallAvailability.updateOne(
          {
            hallId: hall.hallId,
            date: hall.date,
            'timeSlot.name': hall.timeSlot.name,
          },
          {
            $set: { status: 'AVAILABLE' },
            $unset: { lock: 1, bookingId: 1, bookingNumber: 1 },
          },
          { session }
        );
      }

      logAuditEvent(AUDIT_ACTIONS.BOOKING_CANCELLED, userId, {
        bookingId,
        bookingNumber: booking.bookingNumber,
        reason,
        ip,
      });

      eventEmitter.emit('booking:cancelled', {
        bookingId: booking._id.toString(),
        bookingNumber: booking.bookingNumber,
        customerId: booking.customerId.toString(),
        status: booking.status,
        reason,
      });

      logger.info(`Booking cancelled: ${booking.bookingNumber}`);

      return booking;
    });
  }
}

// Export singleton instance
export const bookingService = new BookingService();
export default bookingService;
