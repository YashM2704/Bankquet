/**
 * =================================================================
 * BANKQUET - BOOKING ROUTES
 * =================================================================
 * Booking API endpoints.
 * =================================================================
 */

import { Router } from 'express';
import { bookingController } from '../controllers/index.js';
import { authenticate, requireMinRole, authorize, requirePermissions } from '../middleware/auth.middleware.js';
import { validate, schemas } from '../middleware/validation.middleware.js';
import { USER_ROLES, PERMISSIONS } from '../constants/index.js';
import { z } from 'zod';

const router = Router();

// Validation schemas - validate req.body directly
// Support both single hallId and array of hallIds for flexibility
const createBookingSchema = z.object({
  // Support both formats: hallId (single) or hallIds (array)
  hallId: schemas.objectId.optional(),
  hallIds: z.array(schemas.objectId).optional(),
  eventDate: z.string().refine((date) => {
    const eventDate = new Date(date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return eventDate >= today;
  }, 'Event date must be in the future'),
  eventType: z.string().min(1, 'Event type is required'),
  eventDetails: z.object({
    name: z.string().min(1, 'Event name is required'),
    description: z.string().optional(),
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    expectedGuests: z.number().optional(),
    specialRequests: z.string().optional(),
  }),
  guestCount: z.object({
    expected: z.number().min(1, 'Expected guest count must be at least 1'),
    minimum: z.number().optional(),
    maximum: z.number().optional(),
  }).optional(),
  // Support frontend dateTime format
  dateTime: z.object({
    eventDate: z.string().optional(),
    timeSlot: z.object({
      startTime: z.string(),
      endTime: z.string(),
      name: z.string().optional(),
    }).optional(),
  }).optional(),
  // Support frontend customerInfo format
  customerInfo: z.object({
    name: z.string().optional(),
    email: z.string().email().optional(),
    phone: z.string().optional(),
    alternatePhone: z.string().optional(),
    address: z.object({
      street: z.string().optional(),
      city: z.string().optional(),
      state: z.string().optional(),
      zipCode: z.string().optional(),
      country: z.string().optional(),
    }).optional(),
  }).optional(),
  requirements: z.object({
    catering: z.boolean().optional(),
    decoration: z.boolean().optional(),
    music: z.boolean().optional(),
    photography: z.boolean().optional(),
    parking: z.number().optional(),
    specialNeeds: z.array(z.string()).optional(),
  }).optional(),
  documents: z.array(z.object({
    type: z.string(),
    url: z.string().url(),
    name: z.string(),
  })).optional(),
  specialRequests: z.string().optional(),
  organizationId: schemas.objectId.optional(),
}).refine((data) => data.hallId || (data.hallIds && data.hallIds.length > 0), {
  message: 'At least one hall is required (hallId or hallIds)',
});

const updateDocumentsSchema = z.object({
  documents: z.array(z.object({
    type: z.string(),
    url: z.string().url(),
    name: z.string(),
  })).min(1, 'At least one document is required'),
});

const cancelBookingSchema = z.object({
  reason: z.string().min(1, 'Cancellation reason is required'),
});

// All booking routes require authentication
router.use(authenticate);

// Customer routes
router.post(
  '/',
  validate(createBookingSchema),
  bookingController.createBooking.bind(bookingController)
);

router.get(
  '/',
  bookingController.getBookings.bind(bookingController)
);

router.get(
  '/statistics',
  requireMinRole(USER_ROLES.ADMIN_1),
  bookingController.getStatistics.bind(bookingController)
);

router.get(
  '/:id',
  bookingController.getBookingById.bind(bookingController)
);

router.get(
  '/:id/history',
  bookingController.getBookingHistory.bind(bookingController)
);

router.put(
  '/:id/documents',
  validate(updateDocumentsSchema),
  bookingController.updateDocuments.bind(bookingController)
);

router.post(
  '/:id/cancel',
  validate(cancelBookingSchema),
  bookingController.cancelBooking.bind(bookingController)
);

// ==========================================
// Admin State Transition Routes
// These are convenience endpoints that delegate to booking service
// ==========================================

const approveDocumentsSchema = z.object({
  note: z.string().optional(),
});

const requestChangesSchema = z.object({
  reason: z.string().min(1, 'Reason is required'),
  requiredChanges: z.array(z.string()).min(1, 'At least one required change must be specified'),
});

const rejectDocumentsSchema = z.object({
  reason: z.string().min(1, 'Rejection reason is required'),
});

const requestPaymentSchema = z.object({
  amount: z.number().positive('Amount must be positive'),
  dueDate: z.string().refine((date) => new Date(date) > new Date(), 'Due date must be in the future'),
  note: z.string().optional(),
});

const verifyPaymentSchema = z.object({
  paymentId: z.string().optional(),
  note: z.string().optional(),
});

const finalApproveSchema = z.object({
  note: z.string().optional(),
});

const finalRejectSchema = z.object({
  reason: z.string().min(1, 'Rejection reason is required'),
});

// Import admin controller for state transitions
import { adminController } from '../controllers/index.js';

// Document verification (Admin 1)
router.post(
  '/:id/approve-documents',
  requirePermissions([PERMISSIONS.APPROVE_DOCUMENTS]),
  validate(approveDocumentsSchema),
  adminController.approveDocuments.bind(adminController)
);

router.post(
  '/:id/request-changes',
  requirePermissions([PERMISSIONS.REQUEST_DOCUMENT_CHANGES]),
  validate(requestChangesSchema),
  adminController.requestDocumentChanges.bind(adminController)
);

router.post(
  '/:id/reject-documents',
  requirePermissions([PERMISSIONS.REJECT_DOCUMENTS]),
  validate(rejectDocumentsSchema),
  adminController.rejectDocuments.bind(adminController)
);

// Payment (Admin 2)
router.post(
  '/:id/request-payment',
  requirePermissions([PERMISSIONS.REQUEST_PAYMENT]),
  validate(requestPaymentSchema),
  adminController.requestPayment.bind(adminController)
);

router.post(
  '/:id/verify-payment',
  requirePermissions([PERMISSIONS.VERIFY_PAYMENT]),
  validate(verifyPaymentSchema),
  adminController.verifyPayment.bind(adminController)
);

// Final approval (Admin 3)
router.post(
  '/:id/final-approve',
  requirePermissions([PERMISSIONS.FINAL_APPROVE]),
  validate(finalApproveSchema),
  adminController.finalApprove.bind(adminController)
);

router.post(
  '/:id/final-reject',
  requirePermissions([PERMISSIONS.FINAL_REJECT]),
  validate(finalRejectSchema),
  adminController.finalReject.bind(adminController)
);

export default router;
