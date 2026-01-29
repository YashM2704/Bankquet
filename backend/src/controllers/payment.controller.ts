/**
 * =================================================================
 * BANKQUET - PAYMENT CONTROLLER
 * =================================================================
 * HTTP request handlers for payment endpoints.
 * Handles payment initiation, verification, and refunds.
 * =================================================================
 */

import { Request, Response, NextFunction } from 'express';
import { paymentService } from '../services/index.js';
import { HTTP_STATUS } from '../constants/index.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';

/**
 * Payment Controller Class
 */
export class PaymentController {
  /**
   * POST /api/payments/initiate
   * Initiate a payment for a booking
   */
  async initiatePayment(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const customerId = req.user!.id;
      const {
        bookingId,
        amount,
        currency,
        paymentMethod,
        idempotencyKey,
        organizationId,
      } = req.body;

      const payment = await paymentService.initiatePayment({
        bookingId,
        customerId,
        amount,
        currency,
        paymentMethod,
        idempotencyKey,
        ip: req.ip || req.socket.remoteAddress,
        userAgent: req.get('User-Agent'),
        organizationId,
      });

      res.status(HTTP_STATUS.CREATED).json({
        success: true,
        message: 'Payment initiated successfully',
        data: {
          payment: {
            id: payment._id,
            paymentNumber: payment.paymentNumber,
            amount: payment.amount,
            currency: payment.currency,
            status: payment.status,
            gatewayOrderId: payment.gatewayOrderId,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/payments/:id/verify
   * Verify and complete a payment
   */
  async verifyPayment(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const {
        gatewayPaymentId,
        gatewayOrderId,
        gatewaySignature,
        gatewayResponse,
      } = req.body;

      const payment = await paymentService.verifyAndCompletePayment({
        paymentId: id,
        gatewayPaymentId,
        gatewayOrderId,
        gatewaySignature,
        gatewayResponse,
      });

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Payment verified successfully',
        data: {
          payment: {
            id: payment._id,
            paymentNumber: payment.paymentNumber,
            amount: payment.amount,
            status: payment.status,
            completedAt: payment.completedAt,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/payments/:id/failure
   * Handle payment failure
   */
  async handleFailure(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { errorCode, errorMessage } = req.body;

      const payment = await paymentService.handlePaymentFailure(
        id,
        errorCode,
        errorMessage
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Payment failure recorded',
        data: {
          payment: {
            id: payment._id,
            paymentNumber: payment.paymentNumber,
            status: payment.status,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/payments/:id/refund
   * Process a refund (Admin only)
   */
  async processRefund(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const initiatedBy = req.user!.id;
      const { amount, reason } = req.body;

      const payment = await paymentService.processRefund({
        paymentId: id,
        amount,
        reason,
        initiatedBy,
      });

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Refund processed successfully',
        data: {
          payment: {
            id: payment._id,
            paymentNumber: payment.paymentNumber,
            totalRefunded: payment.totalRefunded,
            status: payment.status,
            refunds: payment.refunds,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/payments/:id
   * Get payment by ID
   */
  async getPaymentById(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const userRole = req.user!.role;

      const payment = await paymentService.getPaymentById(id);

      // Check access: customer can only view own payments
      if (
        userRole === 'CUSTOMER' &&
        payment.customerId.toString() !== userId
      ) {
        res.status(HTTP_STATUS.FORBIDDEN).json({
          success: false,
          message: 'Access denied',
        });
        return;
      }

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { payment },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/payments/booking/:bookingId
   * Get payments for a booking
   */
  async getBookingPayments(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { bookingId } = req.params;

      const payments = await paymentService.getBookingPayments(bookingId);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { payments },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/payments/my
   * Get current user's payment history
   */
  async getMyPayments(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const customerId = req.user!.id;

      const payments = await paymentService.getCustomerPayments(customerId);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { payments },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/payments/webhook
   * Handle payment gateway webhooks
   */
  async handleWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const signature = req.headers['x-razorpay-signature'] || req.headers['stripe-signature'];
      const payload = req.body;

      // TODO: Verify webhook signature based on gateway
      // TODO: Process webhook event

      console.log('Webhook received:', payload);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Webhook processed',
      });
    } catch (error) {
      next(error);
    }
  }
}

// Export singleton instance
export const paymentController = new PaymentController();
export default paymentController;
