/**
 * =================================================================
 * BANKQUET - NOTIFICATION CONTROLLER
 * =================================================================
 * HTTP request handlers for notification endpoints.
 * Handles notification retrieval, marking as read, and deletion.
 * =================================================================
 */

import { Response, NextFunction } from 'express';
import { notificationService } from '../services/index.js';
import { HTTP_STATUS } from '../constants/index.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';

/**
 * Notification Controller Class
 */
export class NotificationController {
  /**
   * GET /api/notifications
   * Get user's notifications
   */
  async getNotifications(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;
      const { page = '1', limit = '20', unreadOnly, type } = req.query;

      const result = await notificationService.getUserNotifications(userId, {
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        unreadOnly: unreadOnly === 'true',
        type: type as any,
      });

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: {
          notifications: result.notifications,
          unreadCount: result.unreadCount,
          pagination: {
            page: parseInt(page as string),
            limit: parseInt(limit as string),
            total: result.total,
            totalPages: Math.ceil(result.total / parseInt(limit as string)),
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/notifications/:id/read
   * Mark notification as read
   */
  async markAsRead(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const userId = req.user!.id;

      const notification = await notificationService.markAsRead(id, userId);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Notification marked as read',
        data: { notification },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/notifications/read-all
   * Mark all notifications as read
   */
  async markAllAsRead(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;

      const count = await notificationService.markAllAsRead(userId);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: `${count} notifications marked as read`,
        data: { count },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/notifications/:id
   * Delete a notification
   */
  async deleteNotification(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const userId = req.user!.id;

      await notificationService.deleteNotification(id, userId);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Notification deleted',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/notifications/read
   * Delete all read notifications
   */
  async deleteReadNotifications(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;

      const count = await notificationService.deleteReadNotifications(userId);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: `${count} notifications deleted`,
        data: { count },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/notifications/unread-count
   * Get unread notification count
   */
  async getUnreadCount(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;

      const result = await notificationService.getUserNotifications(userId, {
        page: 1,
        limit: 1,
      });

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { unreadCount: result.unreadCount },
      });
    } catch (error) {
      next(error);
    }
  }
}

// Export singleton instance
export const notificationController = new NotificationController();
export default notificationController;
