/**
 * =================================================================
 * BANKQUET - ADMIN ROUTES
 * =================================================================
 * Admin workflow API endpoints.
 * Handles document verification, payment verification, final approval.
 * =================================================================
 */

import { Router } from 'express';
import { adminController } from '../controllers/index.js';
import { authenticate, requireMinRole, requirePermissions } from '../middleware/auth.middleware.js';
import { validate, schemas } from '../middleware/validation.middleware.js';
import { USER_ROLES, PERMISSIONS } from '../constants/index.js';
import { z } from 'zod';

const router = Router();

// Validation schemas - validate req.body directly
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
  paymentId: schemas.objectId,
  note: z.string().optional(),
});

const finalApproveSchema = z.object({
  note: z.string().optional(),
});

const finalRejectSchema = z.object({
  reason: z.string().min(1, 'Rejection reason is required'),
});

const toggleUserStatusSchema = z.object({
  isActive: z.boolean(),
});

// All admin routes require authentication
router.use(authenticate);

// Dashboard (all admins)
router.get(
  '/dashboard',
  requireMinRole(USER_ROLES.ADMIN_1),
  adminController.getDashboard.bind(adminController)
);

// ==========================================
// ADMIN 1 Routes - Document Verification
// ==========================================

router.get(
  '/bookings/pending-documents',
  requirePermissions([PERMISSIONS.VERIFY_DOCUMENTS]),
  adminController.getPendingDocuments.bind(adminController)
);

router.post(
  '/bookings/:id/approve-documents',
  requirePermissions([PERMISSIONS.APPROVE_DOCUMENTS]),
  validate(approveDocumentsSchema),
  adminController.approveDocuments.bind(adminController)
);

router.post(
  '/bookings/:id/request-changes',
  requirePermissions([PERMISSIONS.REQUEST_DOCUMENT_CHANGES]),
  validate(requestChangesSchema),
  adminController.requestDocumentChanges.bind(adminController)
);

router.post(
  '/bookings/:id/reject-documents',
  requirePermissions([PERMISSIONS.REJECT_DOCUMENTS]),
  validate(rejectDocumentsSchema),
  adminController.rejectDocuments.bind(adminController)
);

// ==========================================
// ADMIN 2 Routes - Availability & Payment
// ==========================================

router.get(
  '/bookings/pending-payment',
  requirePermissions([PERMISSIONS.CHECK_AVAILABILITY]),
  adminController.getPendingPayment.bind(adminController)
);

router.post(
  '/bookings/:id/request-payment',
  requirePermissions([PERMISSIONS.REQUEST_PAYMENT]),
  validate(requestPaymentSchema),
  adminController.requestPayment.bind(adminController)
);

router.get(
  '/bookings/pending-payment-verification',
  requirePermissions([PERMISSIONS.VERIFY_PAYMENT]),
  adminController.getPendingPaymentVerification.bind(adminController)
);

router.post(
  '/bookings/:id/verify-payment',
  requirePermissions([PERMISSIONS.VERIFY_PAYMENT]),
  validate(verifyPaymentSchema),
  adminController.verifyPayment.bind(adminController)
);

// ==========================================
// ADMIN 3 Routes - Final Approval
// ==========================================

router.get(
  '/bookings/pending-approval',
  requirePermissions([PERMISSIONS.FINAL_APPROVE]),
  adminController.getPendingApproval.bind(adminController)
);

router.post(
  '/bookings/:id/final-approve',
  requirePermissions([PERMISSIONS.FINAL_APPROVE]),
  validate(finalApproveSchema),
  adminController.finalApprove.bind(adminController)
);

router.post(
  '/bookings/:id/final-reject',
  requirePermissions([PERMISSIONS.FINAL_REJECT]),
  validate(finalRejectSchema),
  adminController.finalReject.bind(adminController)
);

// ==========================================
// Admin 3 Routes - User Management (Admin3 is top-level admin)
// ==========================================

router.get(
  '/users',
  requireMinRole(USER_ROLES.ADMIN_3),
  adminController.getUsers.bind(adminController)
);

router.put(
  '/users/:id/status',
  requireMinRole(USER_ROLES.ADMIN_3),
  validate(toggleUserStatusSchema),
  adminController.toggleUserStatus.bind(adminController)
);

export default router;
