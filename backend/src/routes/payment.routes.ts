/**
 * =================================================================
 * BANKQUET - PAYMENT ROUTES
 * =================================================================
 * Payment API endpoints.
 * =================================================================
 */

import { Router } from 'express';
import { paymentController } from '../controllers/index.js';
import { authenticate, requireMinRole, authorize } from '../middleware/auth.middleware.js';
import { validate, schemas } from '../middleware/validation.middleware.js';
import { USER_ROLES, PERMISSIONS } from '../constants/index.js';
import { z } from 'zod';

const router = Router();

// Validation schemas - validate req.body directly
const initiatePaymentSchema = z.object({
  bookingId: schemas.objectId,
  amount: z.number().positive('Amount must be positive'),
  currency: z.string().length(3).default('INR'),
  paymentMethod: z.object({
    type: z.enum(['CARD', 'UPI', 'NET_BANKING', 'WALLET', 'MOCK']),
    last4: z.string().length(4).optional(),
    brand: z.string().optional(),
    upiId: z.string().optional(),
    bankName: z.string().optional(),
    walletProvider: z.string().optional(),
  }),
  idempotencyKey: z.string().uuid().optional(),
  organizationId: schemas.objectId,
});

const verifyPaymentSchema = z.object({
  gatewayPaymentId: z.string().min(1, 'Gateway payment ID is required'),
  gatewayOrderId: z.string().optional(),
  gatewaySignature: z.string().optional(),
  gatewayResponse: z.record(z.unknown()).optional(),
});

const handleFailureSchema = z.object({
  errorCode: z.string().min(1, 'Error code is required'),
  errorMessage: z.string().min(1, 'Error message is required'),
});

const processRefundSchema = z.object({
  amount: z.number().positive('Refund amount must be positive'),
  reason: z.string().min(1, 'Refund reason is required'),
});

// Webhook route (no authentication - uses signature verification)
router.post('/webhook', paymentController.handleWebhook.bind(paymentController));

// Protected routes
router.use(authenticate);

// Customer routes
router.post(
  '/initiate',
  validate(initiatePaymentSchema),
  paymentController.initiatePayment.bind(paymentController)
);

router.post(
  '/:id/verify',
  validate(verifyPaymentSchema),
  paymentController.verifyPayment.bind(paymentController)
);

router.post(
  '/:id/failure',
  validate(handleFailureSchema),
  paymentController.handleFailure.bind(paymentController)
);

router.get(
  '/my',
  paymentController.getMyPayments.bind(paymentController)
);

router.get(
  '/:id',
  paymentController.getPaymentById.bind(paymentController)
);

router.get(
  '/booking/:bookingId',
  paymentController.getBookingPayments.bind(paymentController)
);

// Admin routes
router.post(
  '/:id/refund',
  authorize(PERMISSIONS.PROCESS_REFUNDS),
  validate(processRefundSchema),
  paymentController.processRefund.bind(paymentController)
);

export default router;
