/**
 * =================================================================
 * BANKQUET - NOTIFICATION SERVICE
 * =================================================================
 * Multi-channel notification delivery (in-app, email, SMS, push).
 * Integrates with event system for automatic triggers.
 * =================================================================
 */

import mongoose from 'mongoose';
import { Notification, INotification, User } from '../models/index.js';
import { NotFoundError } from '../utils/errors.js';
import { NOTIFICATION_TYPES, NotificationType } from '../constants/index.js';
import { logger } from '../utils/logger.js';

/**
 * Notification creation input
 */
export interface CreateNotificationInput {
  recipientId: string;
  recipientEmail?: string;
  recipientPhone?: string;
  type: NotificationType;
  title: string;
  message: string;
  channels: ('IN_APP' | 'EMAIL' | 'SMS' | 'PUSH')[];
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  data?: Record<string, unknown>;
  scheduledFor?: Date;
  expiresAt?: Date;
  organizationId?: string;
}

/**
 * Email provider interface
 */
interface IEmailProvider {
  send(to: string, subject: string, body: string, html?: string): Promise<boolean>;
}

/**
 * SMS provider interface
 */
interface ISMSProvider {
  send(to: string, message: string): Promise<boolean>;
}

/**
 * Push notification provider interface
 */
interface IPushProvider {
  send(deviceToken: string, title: string, body: string, data?: Record<string, unknown>): Promise<boolean>;
}

/**
 * Mock Email Provider for development
 */
class MockEmailProvider implements IEmailProvider {
  async send(to: string, subject: string, body: string): Promise<boolean> {
    logger.info(`[MOCK EMAIL] To: ${to}, Subject: ${subject}`);
    logger.debug(`[MOCK EMAIL] Body: ${body}`);
    return true;
  }
}

/**
 * Mock SMS Provider for development
 */
class MockSMSProvider implements ISMSProvider {
  async send(to: string, message: string): Promise<boolean> {
    logger.info(`[MOCK SMS] To: ${to}, Message: ${message}`);
    return true;
  }
}

/**
 * Mock Push Provider for development
 */
class MockPushProvider implements IPushProvider {
  async send(deviceToken: string, title: string, body: string): Promise<boolean> {
    logger.info(`[MOCK PUSH] Token: ${deviceToken}, Title: ${title}`);
    return true;
  }
}

/**
 * Notification Service Class
 */
export class NotificationService {
  private emailProvider: IEmailProvider;
  private smsProvider: ISMSProvider;
  private pushProvider: IPushProvider;

  constructor() {
    // Initialize providers (using mocks for now)
    this.emailProvider = new MockEmailProvider();
    this.smsProvider = new MockSMSProvider();
    this.pushProvider = new MockPushProvider();
  }

  /**
   * Create and send a notification
   */
  async createNotification(input: CreateNotificationInput): Promise<INotification> {
    const {
      recipientId,
      recipientEmail,
      recipientPhone,
      type,
      title,
      message,
      channels,
      priority = 'MEDIUM',
      data,
      scheduledFor,
      expiresAt,
      organizationId,
    } = input;

    // Get recipient info if not provided
    let email = recipientEmail;
    let phone = recipientPhone;
    let deviceTokens: string[] = [];
    let userOrgId = organizationId;

    const user = await User.findById(recipientId);
    if (user) {
      email = email || user.email;
      phone = phone || user.phone;
      deviceTokens = user.deviceTokens || [];
      // Get organizationId from user if not provided
      if (!userOrgId && user.organizationId) {
        userOrgId = user.organizationId.toString();
      }
    }

    // If still no organizationId, we need to get it somehow - use a default or throw
    if (!userOrgId) {
      // Try to get from the first organization (for single-tenant setups)
      const { default: OrganizationModel } = await import('../models/index.js');
      // Just use a placeholder for notifications without organization context
      logger.warn(`Creating notification without organizationId for user ${recipientId}`);
    }

    // Create notification record
    const notification = new Notification({
      userId: new mongoose.Types.ObjectId(recipientId),
      type,
      title,
      message,
      channels,
      priority,
      data,
      scheduledFor: scheduledFor || new Date(),
      expiresAt,
      organizationId: userOrgId
        ? new mongoose.Types.ObjectId(userOrgId)
        : undefined,
      deliveryStatus: channels.map((channel) => ({
        channel,
        status: scheduledFor && scheduledFor > new Date() ? 'PENDING' : 'PENDING',
      })),
    });

    await notification.save();

    // If not scheduled for future, send immediately
    if (!scheduledFor || scheduledFor <= new Date()) {
      await this.deliverNotification(notification, email, phone, deviceTokens);
    }

    return notification;
  }

  /**
   * Deliver notification through all channels
   */
  private async deliverNotification(
    notification: INotification,
    email?: string,
    phone?: string,
    deviceTokens: string[] = []
  ): Promise<void> {
    const deliveryPromises: Promise<void>[] = [];

    for (const channelStatus of notification.deliveryStatus) {
      switch (channelStatus.channel) {
        case 'IN_APP':
          // In-app notifications are delivered via WebSocket
          channelStatus.status = 'SENT';
          channelStatus.sentAt = new Date();
          break;

        case 'EMAIL':
          if (email) {
            deliveryPromises.push(
              this.sendEmail(notification, email, channelStatus)
            );
          } else {
            channelStatus.status = 'FAILED';
            channelStatus.error = 'No email address available';
          }
          break;

        case 'SMS':
          if (phone) {
            deliveryPromises.push(
              this.sendSMS(notification, phone, channelStatus)
            );
          } else {
            channelStatus.status = 'FAILED';
            channelStatus.error = 'No phone number available';
          }
          break;

        case 'PUSH':
          if (deviceTokens.length > 0) {
            deliveryPromises.push(
              this.sendPush(notification, deviceTokens, channelStatus)
            );
          } else {
            channelStatus.status = 'FAILED';
            channelStatus.error = 'No device tokens available';
          }
          break;
      }
    }

    await Promise.all(deliveryPromises);
    await notification.save();
  }

  /**
   * Send email notification
   */
  private async sendEmail(
    notification: INotification,
    email: string,
    channelStatus: { channel: string; status: string; sentAt?: Date; error?: string }
  ): Promise<void> {
    try {
      const htmlBody = this.generateEmailHTML(notification);
      const success = await this.emailProvider.send(
        email,
        notification.title,
        notification.message,
        htmlBody
      );

      if (success) {
        channelStatus.status = 'SENT';
        channelStatus.sentAt = new Date();
      } else {
        channelStatus.status = 'FAILED';
        channelStatus.error = 'Email send failed';
      }
    } catch (error) {
      channelStatus.status = 'FAILED';
      channelStatus.error = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Email send error:', error);
    }
  }

  /**
   * Send SMS notification
   */
  private async sendSMS(
    notification: INotification,
    phone: string,
    channelStatus: { channel: string; status: string; sentAt?: Date; error?: string }
  ): Promise<void> {
    try {
      const success = await this.smsProvider.send(phone, notification.message);

      if (success) {
        channelStatus.status = 'SENT';
        channelStatus.sentAt = new Date();
      } else {
        channelStatus.status = 'FAILED';
        channelStatus.error = 'SMS send failed';
      }
    } catch (error) {
      channelStatus.status = 'FAILED';
      channelStatus.error = error instanceof Error ? error.message : 'Unknown error';
      logger.error('SMS send error:', error);
    }
  }

  /**
   * Send push notification
   */
  private async sendPush(
    notification: INotification,
    deviceTokens: string[],
    channelStatus: { channel: string; status: string; sentAt?: Date; error?: string }
  ): Promise<void> {
    try {
      const results = await Promise.all(
        deviceTokens.map((token) =>
          this.pushProvider.send(
            token,
            notification.title,
            notification.message,
            notification.data || undefined
          )
        )
      );

      if (results.some((r) => r)) {
        channelStatus.status = 'SENT';
        channelStatus.sentAt = new Date();
      } else {
        channelStatus.status = 'FAILED';
        channelStatus.error = 'All push notifications failed';
      }
    } catch (error) {
      channelStatus.status = 'FAILED';
      channelStatus.error = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Push notification error:', error);
    }
  }

  /**
   * Generate HTML email body
   */
  private generateEmailHTML(notification: INotification): string {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${notification.title}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
          .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }
          .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
          .button { display: inline-block; background: #667eea; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin-top: 20px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Bankquet</h1>
          </div>
          <div class="content">
            <h2>${notification.title}</h2>
            <p>${notification.message}</p>
          </div>
          <div class="footer">
            <p>This is an automated message from Bankquet. Please do not reply directly to this email.</p>
            <p>&copy; ${new Date().getFullYear()} Bankquet. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Get user notifications
   */
  async getUserNotifications(
    userId: string,
    options: {
      page?: number;
      limit?: number;
      unreadOnly?: boolean;
      type?: NotificationType;
    } = {}
  ): Promise<{
    notifications: INotification[];
    total: number;
    unreadCount: number;
  }> {
    const { page = 1, limit = 20, unreadOnly = false, type } = options;

    const query: any = {
      recipientId: new mongoose.Types.ObjectId(userId),
    };

    if (unreadOnly) {
      query.isRead = false;
    }

    if (type) {
      query.type = type;
    }

    const skip = (page - 1) * limit;

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Notification.countDocuments(query),
      Notification.countDocuments({
        recipientId: new mongoose.Types.ObjectId(userId),
        isRead: false,
      }),
    ]);

    return { notifications, total, unreadCount };
  }

  /**
   * Mark notification as read
   */
  async markAsRead(
    notificationId: string,
    userId: string
  ): Promise<INotification> {
    const notification = await Notification.findOne({
      _id: notificationId,
      recipientId: userId,
    });

    if (!notification) {
      throw new NotFoundError('Notification');
    }

    notification.isRead = true;
    notification.readAt = new Date();
    await notification.save();

    return notification;
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(userId: string): Promise<number> {
    const result = await Notification.updateMany(
      {
        recipientId: new mongoose.Types.ObjectId(userId),
        isRead: false,
      },
      {
        $set: {
          isRead: true,
          readAt: new Date(),
        },
      }
    );

    return result.modifiedCount;
  }

  /**
   * Delete notification
   */
  async deleteNotification(
    notificationId: string,
    userId: string
  ): Promise<void> {
    const result = await Notification.deleteOne({
      _id: notificationId,
      recipientId: userId,
    });

    if (result.deletedCount === 0) {
      throw new NotFoundError('Notification');
    }
  }

  /**
   * Delete all read notifications
   */
  async deleteReadNotifications(userId: string): Promise<number> {
    const result = await Notification.deleteMany({
      recipientId: new mongoose.Types.ObjectId(userId),
      isRead: true,
    });

    return result.deletedCount;
  }

  /**
   * Send booking status notification
   */
  async sendBookingStatusNotification(
    userId: string,
    bookingNumber: string,
    status: string,
    additionalInfo?: Record<string, unknown>
  ): Promise<INotification> {
    const statusMessages: Record<string, { title: string; message: string }> = {
      DOCUMENTS_VERIFIED: {
        title: 'Documents Verified',
        message: `Your documents for booking ${bookingNumber} have been verified and approved.`,
      },
      DOCUMENT_CHANGES_REQUESTED: {
        title: 'Document Changes Required',
        message: `Changes have been requested for your booking ${bookingNumber}. Please review and update your documents.`,
      },
      DOCUMENTS_REJECTED: {
        title: 'Documents Rejected',
        message: `Unfortunately, the documents for booking ${bookingNumber} have been rejected.`,
      },
      PAYMENT_REQUESTED: {
        title: 'Payment Required',
        message: `Payment is now required for your booking ${bookingNumber}. Please complete the payment to proceed.`,
      },
      PAYMENT_VERIFIED: {
        title: 'Payment Confirmed',
        message: `Your payment for booking ${bookingNumber} has been verified and confirmed.`,
      },
      FINAL_APPROVED: {
        title: 'Booking Confirmed! 🎉',
        message: `Great news! Your booking ${bookingNumber} has been approved and confirmed.`,
      },
      FINAL_REJECTED: {
        title: 'Booking Rejected',
        message: `We regret to inform you that booking ${bookingNumber} has been rejected.`,
      },
      CANCELLED: {
        title: 'Booking Cancelled',
        message: `Booking ${bookingNumber} has been cancelled.`,
      },
    };

    const messageInfo = statusMessages[status] || {
      title: 'Booking Update',
      message: `Your booking ${bookingNumber} status has been updated to ${status}.`,
    };

    return this.createNotification({
      recipientId: userId,
      type: NOTIFICATION_TYPES.BOOKING_STATUS_UPDATE as NotificationType,
      title: messageInfo.title,
      message: messageInfo.message,
      channels: ['IN_APP', 'EMAIL'],
      priority: status === 'FINAL_APPROVED' ? 'HIGH' : 'MEDIUM',
      data: { bookingNumber, status, ...additionalInfo },
    });
  }

  /**
   * Send admin notification for new booking
   */
  async notifyAdminsNewBooking(
    bookingNumber: string,
    organizationId: string,
    customerName: string
  ): Promise<void> {
    // Find all Admin1 users for the organization
    const admins = await User.find({
      role: 'ADMIN_1',
      organizationId: new mongoose.Types.ObjectId(organizationId),
      isActive: true,
    });

    const notifications = admins.map((admin) =>
      this.createNotification({
        recipientId: admin._id.toString(),
        type: NOTIFICATION_TYPES.ADMIN_ALERT as NotificationType,
        title: 'New Booking Received',
        message: `New booking ${bookingNumber} from ${customerName} requires document verification.`,
        channels: ['IN_APP', 'EMAIL'],
        priority: 'HIGH',
        organizationId,
      })
    );

    await Promise.all(notifications);
  }

  /**
   * Send payment reminder
   */
  async sendPaymentReminder(
    userId: string,
    bookingNumber: string,
    amount: number,
    dueDate: Date
  ): Promise<INotification> {
    return this.createNotification({
      recipientId: userId,
      type: NOTIFICATION_TYPES.PAYMENT_REMINDER as NotificationType,
      title: 'Payment Reminder',
      message: `Please complete the payment of ₹${amount.toLocaleString()} for booking ${bookingNumber} by ${dueDate.toLocaleDateString()}.`,
      channels: ['IN_APP', 'EMAIL', 'SMS'],
      priority: 'HIGH',
      data: { bookingNumber, amount, dueDate: dueDate.toISOString() },
    });
  }
}

// Export singleton instance
export const notificationService = new NotificationService();
export default notificationService;
