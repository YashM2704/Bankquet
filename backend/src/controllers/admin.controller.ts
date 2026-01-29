/**
 * =================================================================
 * BANKQUET - ADMIN CONTROLLER
 * =================================================================
 * HTTP request handlers for admin workflow endpoints.
 * Handles document verification, payment verification, final approval.
 * =================================================================
 */

import { Response, NextFunction } from 'express';
import { bookingService, notificationService } from '../services/index.js';
import { HTTP_STATUS, BOOKING_STATUS, USER_ROLES } from '../constants/index.js';
import { logger } from '../utils/logger.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';

/**
 * Admin Controller Class
 */
export class AdminController {
  // ==========================================
  // ADMIN 1 - Document Verification
  // ==========================================

  /**
   * GET /api/admin/bookings/pending-documents
   * Get bookings pending document verification (Admin 1)
   */
  async getPendingDocuments(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page = '1', limit = '10', organizationId } = req.query;

      const { Booking } = await import('../models/index.js');

      const query: any = {
        status: BOOKING_STATUS.ACTION_PENDING,
      };

      if (organizationId) {
        query.organizationId = organizationId;
      }

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

      const [bookings, total] = await Promise.all([
        Booking.find(query)
          .sort({ createdAt: 1 }) // Oldest first
          .skip(skip)
          .limit(parseInt(limit as string))
          .populate('halls.hallId', 'name')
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
   * POST /api/admin/bookings/:id/approve-documents
   * Approve booking documents (Admin 1)
   */
  async approveDocuments(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const adminId = req.user!.id;
      const { note } = req.body;

      const booking = await bookingService.approveDocuments(id, adminId, note);

      // Notify customer
      await notificationService.sendBookingStatusNotification(
        booking.customerId.toString(),
        booking.bookingNumber,
        'DOCUMENTS_VERIFIED'
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Documents approved successfully',
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/admin/bookings/:id/request-changes
   * Request document changes (Admin 1)
   */
  async requestDocumentChanges(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const adminId = req.user!.id;
      const { reason, requiredChanges } = req.body;

      // Combine reason with required changes for the service
      const changeRequests = [reason, ...(requiredChanges || [])].filter(Boolean);
      
      const booking = await bookingService.requestDocumentChanges(
        id,
        adminId,
        changeRequests
      );

      // Notify customer
      await notificationService.sendBookingStatusNotification(
        booking.customerId.toString(),
        booking.bookingNumber,
        'DOCUMENT_CHANGES_REQUESTED',
        { reason, requiredChanges }
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Document changes requested',
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/admin/bookings/:id/reject-documents
   * Reject booking documents (Admin 1)
   */
  async rejectDocuments(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const adminId = req.user!.id;
      const { reason } = req.body;

      const booking = await bookingService.rejectDocuments(id, adminId, reason);

      // Notify customer
      await notificationService.sendBookingStatusNotification(
        booking.customerId.toString(),
        booking.bookingNumber,
        'DOCUMENTS_REJECTED',
        { reason }
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Documents rejected',
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  }

  // ==========================================
  // ADMIN 2 - Availability & Payment
  // ==========================================

  /**
   * GET /api/admin/bookings/pending-payment
   * Get bookings awaiting payment request (Admin 2)
   */
  async getPendingPayment(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page = '1', limit = '10', organizationId } = req.query;

      const { Booking } = await import('../models/index.js');

      const query: any = {
        status: BOOKING_STATUS.DOCUMENTS_VERIFIED,
      };

      if (organizationId) {
        query.organizationId = organizationId;
      }

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

      const [bookings, total] = await Promise.all([
        Booking.find(query)
          .sort({ createdAt: 1 })
          .skip(skip)
          .limit(parseInt(limit as string))
          .populate('halls.hallId', 'name pricing')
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
   * POST /api/admin/bookings/:id/request-payment
   * Send payment request to customer (Admin 2)
   */
  async requestPayment(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const adminId = req.user!.id;
      const { 
        amount, 
        dueDate, 
        note,
        installmentType,
        customInstallments,
        lateFeePercentage,
        acceptedPaymentMethods,
        bankDetails,
      } = req.body;

      const booking = await bookingService.requestPayment(id, adminId, {
        amount,
        dueDate: new Date(dueDate),
        note,
        installmentType,
        customInstallments,
        lateFeePercentage,
        acceptedPaymentMethods,
        bankDetails,
      });

      // Notify customer
      await notificationService.sendBookingStatusNotification(
        booking.customerId.toString(),
        booking.bookingNumber,
        'PAYMENT_REQUESTED',
        { 
          amount, 
          dueDate,
          installmentType: installmentType || 'FULL',
          installments: booking.paymentRequest?.installmentPlan?.installments,
        }
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Payment request sent to customer',
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/admin/bookings/pending-payment-verification
   * Get bookings with pending payments to verify (Admin 2)
   */
  async getPendingPaymentVerification(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page = '1', limit = '10', organizationId } = req.query;

      const { Booking } = await import('../models/index.js');

      const query: any = {
        status: BOOKING_STATUS.PAYMENT_PENDING,
      };

      if (organizationId) {
        query.organizationId = organizationId;
      }

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

      const [bookings, total] = await Promise.all([
        Booking.find(query)
          .sort({ createdAt: 1 })
          .skip(skip)
          .limit(parseInt(limit as string))
          .populate('halls.hallId', 'name')
          .populate('customerId', 'firstName lastName email phone')
          .populate('paymentId'),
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
   * POST /api/admin/bookings/:id/verify-payment
   * Verify payment completion (Admin 2)
   */
  async verifyPayment(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const adminId = req.user!.id;
      // paymentId and note are logged but not used in state transition
      // const { paymentId, note } = req.body;

      const booking = await bookingService.verifyPayment(id, adminId);

      // Notify customer
      await notificationService.sendBookingStatusNotification(
        booking.customerId.toString(),
        booking.bookingNumber,
        'PAYMENT_VERIFIED'
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Payment verified successfully',
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  }

  // ==========================================
  // ADMIN 3 - Final Approval
  // ==========================================

  /**
   * GET /api/admin/bookings/pending-approval
   * Get bookings awaiting final approval (Admin 3)
   */
  async getPendingApproval(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page = '1', limit = '10', organizationId } = req.query;

      const { Booking } = await import('../models/index.js');

      const query: any = {
        status: BOOKING_STATUS.PAYMENT_VERIFIED,
      };

      if (organizationId) {
        query.organizationId = organizationId;
      }

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

      const [bookings, total] = await Promise.all([
        Booking.find(query)
          .sort({ createdAt: 1 })
          .skip(skip)
          .limit(parseInt(limit as string))
          .populate('halls.hallId', 'name images pricing')
          .populate('customerId', 'firstName lastName email phone')
          .populate('paymentId'),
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
   * POST /api/admin/bookings/:id/final-approve
   * Give final approval to booking (Admin 3)
   */
  async finalApprove(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const adminId = req.user!.id;
      // Note is ignored for now - just for UI feedback
      // const { note } = req.body;

      const booking = await bookingService.finalApprove(id, adminId);

      // Notify customer
      await notificationService.sendBookingStatusNotification(
        booking.customerId.toString(),
        booking.bookingNumber,
        'FINAL_APPROVED',
        { eventDate: booking.halls?.[0]?.date?.toISOString() || new Date().toISOString() }
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Booking approved successfully',
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/admin/bookings/:id/final-reject
   * Reject booking at final stage (Admin 3)
   */
  async finalReject(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const adminId = req.user!.id;
      const { reason } = req.body;

      const booking = await bookingService.finalReject(id, adminId, reason);

      // Notify customer
      await notificationService.sendBookingStatusNotification(
        booking.customerId.toString(),
        booking.bookingNumber,
        'FINAL_REJECTED',
        { reason }
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Booking rejected',
        data: { booking },
      });
    } catch (error) {
      next(error);
    }
  }

  // ==========================================
  // Shared Admin Functions
  // ==========================================

  /**
   * GET /api/admin/dashboard
   * Get admin dashboard data
   */
  async getDashboard(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userRole = req.user!.role;
      const { organizationId } = req.query;

      const { Booking } = await import('../models/index.js');

      const baseQuery: any = {};
      if (organizationId) {
        baseQuery.organizationId = organizationId;
      }

      // Get counts based on role
      // ADMIN_3 is top-level admin and can see all counts
      let pendingCounts: any = {};

      if (userRole === USER_ROLES.ADMIN_1 || userRole === USER_ROLES.ADMIN_3) {
        pendingCounts.pendingDocuments = await Booking.countDocuments({
          ...baseQuery,
          status: BOOKING_STATUS.ACTION_PENDING,
        });
      }

      if (userRole === USER_ROLES.ADMIN_2 || userRole === USER_ROLES.ADMIN_3) {
        pendingCounts.pendingPaymentRequest = await Booking.countDocuments({
          ...baseQuery,
          status: BOOKING_STATUS.DOCUMENTS_VERIFIED,
        });
        pendingCounts.pendingPaymentVerification = await Booking.countDocuments({
          ...baseQuery,
          status: BOOKING_STATUS.PAYMENT_PENDING,
        });
      }

      if (userRole === USER_ROLES.ADMIN_3) {
        pendingCounts.pendingApproval = await Booking.countDocuments({
          ...baseQuery,
          status: BOOKING_STATUS.PAYMENT_VERIFIED,
        });
      }

      // Get recent activity
      const recentBookings = await Booking.find(baseQuery)
        .sort({ updatedAt: -1 })
        .limit(10)
        .populate('customerId', 'firstName lastName')
        .select('bookingNumber status halls updatedAt');

      // Get today's stats
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      const todayStats = await Booking.aggregate([
        {
          $match: {
            ...baseQuery,
            updatedAt: { $gte: today, $lt: tomorrow },
          },
        },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: {
          pendingCounts,
          recentBookings,
          todayStats: todayStats.map((s) => ({
            status: s._id,
            count: s.count,
          })),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/admin/users
   * Get all users (Super Admin)
   */
  async getUsers(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page = '1', limit = '10', role, search, organizationId } = req.query;

      const { User } = await import('../models/index.js');

      const query: any = { isDeleted: false };

      if (role) {
        query.role = role;
      }

      if (organizationId) {
        query.organizationId = organizationId;
      }

      if (search) {
        query.$or = [
          { email: new RegExp(search as string, 'i') },
          { firstName: new RegExp(search as string, 'i') },
          { lastName: new RegExp(search as string, 'i') },
        ];
      }

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

      const [users, total] = await Promise.all([
        User.find(query)
          .select('-password -refreshTokens')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit as string)),
        User.countDocuments(query),
      ]);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: {
          users,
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
   * PUT /api/admin/users/:id/status
   * Toggle user active status (Super Admin)
   */
  async toggleUserStatus(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { isActive } = req.body;
      const adminId = req.user!.id;

      // Prevent self-deactivation
      if (id === adminId) {
        res.status(HTTP_STATUS.BAD_REQUEST).json({
          success: false,
          message: 'Cannot deactivate your own account',
        });
        return;
      }

      const { User } = await import('../models/index.js');
      const user = await User.findByIdAndUpdate(
        id,
        { $set: { isActive } },
        { new: true }
      ).select('-password -refreshTokens');

      if (!user) {
        res.status(HTTP_STATUS.NOT_FOUND).json({
          success: false,
          message: 'User not found',
        });
        return;
      }

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: `User ${isActive ? 'activated' : 'deactivated'} successfully`,
        data: { user },
      });
    } catch (error) {
      next(error);
    }
  }
}

// Export singleton instance
export const adminController = new AdminController();
export default adminController;
