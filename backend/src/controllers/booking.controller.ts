/**
 * =================================================================
 * BANKQUET - BOOKING CONTROLLER
 * =================================================================
 * HTTP request handlers for booking endpoints.
 * Handles booking creation, status updates, and retrieval.
 * =================================================================
 */

import { Request, Response, NextFunction } from 'express';
import { bookingService } from '../services/index.js';
import { HTTP_STATUS, BOOKING_STATUS, USER_ROLES } from '../constants/index.js';
import { logger } from '../utils/logger.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';

/**
 * Helper to extract customerId string from a booking
 * Handles both populated (object with id) and unpopulated (ObjectId) customerId
 */
function getBookingCustomerId(booking: { customerId: unknown }): string {
  if (typeof booking.customerId === 'object' && booking.customerId !== null) {
    const populated = booking.customerId as { id?: string; _id?: { toString(): string } };
    return populated.id || populated._id?.toString() || '';
  }
  return String(booking.customerId);
}

/**
 * Booking Controller Class
 */
export class BookingController {
  /**
   * POST /api/bookings
   * Create a new booking
   */
  async createBooking(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const customerId = req.user!.userId || req.user!.id;
      const {
        hallId,
        hallIds,
        eventDate,
        eventType,
        eventDetails,
        guestCount,
        requirements,
        documents,
        specialRequests,
        organizationId,
        dateTime,
        customerInfo,
      } = req.body;

      // Get customer info from request body or user profile
      const { User } = await import('../models/index.js');
      const user = await User.findById(customerId);
      
      const customerName = customerInfo?.name || `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'Customer';
      const customerEmail = customerInfo?.email || user?.email || '';
      const customerPhone = customerInfo?.phone || user?.phone || '';

      // Support both hallId (single) and hallIds (array) formats
      const resolvedHallIds = hallIds || (hallId ? [hallId] : []);
      
      // Support both eventDate and dateTime.eventDate formats
      const resolvedEventDate = eventDate || dateTime?.eventDate;
      
      // Extract time slot info
      const startTime = eventDetails?.startTime || dateTime?.timeSlot?.startTime || '09:00';
      const endTime = eventDetails?.endTime || dateTime?.timeSlot?.endTime || '18:00';
      const timeSlotName = dateTime?.timeSlot?.name || 'FULL_DAY';
      
      // Resolve guest count
      const expectedGuests = guestCount?.expected || eventDetails?.expectedGuests || 50;

      // Build halls array for the booking service
      const halls = resolvedHallIds.map((hId: string) => ({
        hallId: hId,
        date: new Date(resolvedEventDate),
        timeSlot: {
          startTime,
          endTime,
          name: timeSlotName,
        },
        guestCount: expectedGuests,
      }));

      // Get organization ID from first hall if not provided
      let resolvedOrgId = organizationId || req.user!.organizationId;
      if (!resolvedOrgId && resolvedHallIds.length > 0) {
        const { BanquetHall } = await import('../models/index.js');
        const hall = await BanquetHall.findById(resolvedHallIds[0]);
        resolvedOrgId = hall?.organizationId?.toString();
      }

      const booking = await bookingService.createBooking({
        customerId,
        customerName,
        customerEmail,
        customerPhone,
        halls,
        eventType: eventType || eventDetails?.type || 'OTHER',
        eventName: eventDetails?.name,
        eventDescription: eventDetails?.description,
        specialRequests: specialRequests || eventDetails?.specialRequests,
        organizationId: resolvedOrgId,
      });

      res.status(HTTP_STATUS.CREATED).json({
        success: true,
        message: 'Booking created successfully. Awaiting document verification.',
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/bookings/:id
   * Get booking by ID
   */
  async getBookingById(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const userRole = req.user!.role;

      const booking = await bookingService.getBookingById(id);

      // Check access: customer can only view own bookings, admins can view all
      const bookingCustomerId = getBookingCustomerId(booking);
      
      if (
        userRole === USER_ROLES.CUSTOMER &&
        bookingCustomerId !== userId
      ) {
        res.status(HTTP_STATUS.FORBIDDEN).json({
          success: false,
          message: 'Access denied',
        });
        return;
      }

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/bookings
   * Get user's bookings (customer) or all bookings (admin)
   */
  async getBookings(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;
      const userRole = req.user!.role;
      const {
        page = '1',
        limit = '10',
        status,
        startDate,
        endDate,
        organizationId,
      } = req.query;

      const { Booking } = await import('../models/index.js');
      
      const query: any = {};

      // Customers see only their bookings
      if (userRole === USER_ROLES.CUSTOMER) {
        query.customerId = userId;
      } else if (organizationId) {
        // Admins can filter by organization
        query.organizationId = organizationId;
      }

      // Apply filters - support comma-separated status values
      if (status) {
        const statusArray = (status as string).split(',').map(s => s.trim());
        if (statusArray.length > 1) {
          query.status = { $in: statusArray };
        } else {
          query.status = statusArray[0];
        }
      }

      if (startDate || endDate) {
        query.eventDate = {};
        if (startDate) query.eventDate.$gte = new Date(startDate as string);
        if (endDate) query.eventDate.$lte = new Date(endDate as string);
      }

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

      const [bookings, total] = await Promise.all([
        Booking.find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit as string))
          .populate('halls.hallId', 'name images')
          .populate('customerId', 'firstName lastName email phone'),
        Booking.countDocuments(query),
      ]);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: {
          bookings,
          pagination: {
            page: parseInt(page as string),
            limit: parseInt(limit as string),
            total,
            totalPages: Math.ceil(total / parseInt(limit as string)),
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/bookings/:id/documents
   * Update booking documents (customer resubmission)
   */
  async updateDocuments(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const customerId = req.user!.id;
      const { documents } = req.body;

      const booking = await bookingService.getBookingById(id);

      // Verify ownership
      if (getBookingCustomerId(booking) !== customerId) {
        res.status(HTTP_STATUS.FORBIDDEN).json({
          success: false,
          message: 'Access denied',
        });
        return;
      }

      // Only allow updates if documents were requested
      if (booking.status !== BOOKING_STATUS.DOCUMENT_CHANGES_REQUESTED) {
        res.status(HTTP_STATUS.BAD_REQUEST).json({
          success: false,
          message: 'Documents can only be updated when changes are requested',
        });
        return;
      }

      // Update documents and transition back to pending
      const { Booking } = await import('../models/index.js');
      const updatedBooking = await Booking.findByIdAndUpdate(
        id,
        {
          $set: { documents },
          $push: {
            statusHistory: {
              status: BOOKING_STATUS.ACTION_PENDING,
              changedBy: customerId,
              changedAt: new Date(),
              note: 'Documents resubmitted',
            },
          },
        },
        { new: true }
      );

      if (updatedBooking) {
        await updatedBooking.transitionTo(
          BOOKING_STATUS.ACTION_PENDING,
          updatedBooking.customerId,
          'CUSTOMER',
          'Documents resubmitted'
        );
      }

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Documents updated successfully',
        data: { booking: updatedBooking },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/bookings/:id/cancel
   * Cancel a booking
   */
  async cancelBooking(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const userRole = req.user!.role;
      const { reason } = req.body;

      const booking = await bookingService.getBookingById(id);

      // Customers can only cancel their own bookings
      if (
        userRole === USER_ROLES.CUSTOMER &&
        getBookingCustomerId(booking) !== userId
      ) {
        res.status(HTTP_STATUS.FORBIDDEN).json({
          success: false,
          message: 'Access denied',
        });
        return;
      }

      const updatedBooking = await bookingService.cancelBooking(
        id,
        userId,
        userRole,
        reason || 'Cancelled by user'
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Booking cancelled successfully',
        data: { booking: updatedBooking },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/bookings/:id/history
   * Get booking status history
   */
  async getBookingHistory(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const userRole = req.user!.role;

      const booking = await bookingService.getBookingById(id);

      // Check access
      if (
        userRole === USER_ROLES.CUSTOMER &&
        getBookingCustomerId(booking) !== userId
      ) {
        res.status(HTTP_STATUS.FORBIDDEN).json({
          success: false,
          message: 'Access denied',
        });
        return;
      }

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: {
          bookingNumber: booking.bookingNumber,
          currentStatus: booking.status,
          history: booking.statusHistory,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/bookings/statistics
   * Get booking statistics (admin only)
   */
  async getStatistics(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { startDate, endDate, organizationId } = req.query;

      const { Booking } = await import('../models/index.js');

      const matchStage: any = {};
      
      if (organizationId) {
        matchStage.organizationId = organizationId;
      }

      if (startDate || endDate) {
        matchStage.createdAt = {};
        if (startDate) matchStage.createdAt.$gte = new Date(startDate as string);
        if (endDate) matchStage.createdAt.$lte = new Date(endDate as string);
      }

      const [statusStats, revenueStats, monthlyTrend] = await Promise.all([
        // Bookings by status
        Booking.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 },
              totalAmount: { $sum: '$pricing.totalAmount' },
            },
          },
        ]),

        // Revenue statistics
        Booking.aggregate([
          {
            $match: {
              ...matchStage,
              status: BOOKING_STATUS.FINAL_APPROVED,
            },
          },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$pricing.totalAmount' },
              totalBookings: { $sum: 1 },
              averageBookingValue: { $avg: '$pricing.totalAmount' },
            },
          },
        ]),

        // Monthly trend (last 6 months)
        Booking.aggregate([
          {
            $match: {
              ...matchStage,
              createdAt: {
                $gte: new Date(Date.now() - 6 * 30 * 24 * 60 * 60 * 1000),
              },
            },
          },
          {
            $group: {
              _id: {
                year: { $year: '$createdAt' },
                month: { $month: '$createdAt' },
              },
              count: { $sum: 1 },
              revenue: { $sum: '$pricing.totalAmount' },
            },
          },
          { $sort: { '_id.year': 1, '_id.month': 1 } },
        ]),
      ]);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: {
          byStatus: statusStats.map((s) => ({
            status: s._id,
            count: s.count,
            totalAmount: s.totalAmount,
          })),
          revenue: revenueStats[0] || {
            totalRevenue: 0,
            totalBookings: 0,
            averageBookingValue: 0,
          },
          monthlyTrend: monthlyTrend.map((m) => ({
            year: m._id.year,
            month: m._id.month,
            count: m.count,
            revenue: m.revenue,
          })),
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

// Export singleton instance
export const bookingController = new BookingController();
export default bookingController;
