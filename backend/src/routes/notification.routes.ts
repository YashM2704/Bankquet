/**
 * =================================================================
 * BANKQUET - NOTIFICATION ROUTES
 * =================================================================
 * Notification API endpoints.
 * =================================================================
 */

import { Router } from 'express';
import { notificationController } from '../controllers/index.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// All notification routes require authentication
router.use(authenticate);

router.get(
  '/',
  notificationController.getNotifications.bind(notificationController)
);

router.get(
  '/unread-count',
  notificationController.getUnreadCount.bind(notificationController)
);

router.put(
  '/read-all',
  notificationController.markAllAsRead.bind(notificationController)
);

router.delete(
  '/read',
  notificationController.deleteReadNotifications.bind(notificationController)
);

router.put(
  '/:id/read',
  notificationController.markAsRead.bind(notificationController)
);

router.delete(
  '/:id',
  notificationController.deleteNotification.bind(notificationController)
);

export default router;
