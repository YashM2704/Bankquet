/**
 * =================================================================
 * BANKQUET - NOTIFICATION MODEL
 * =================================================================
 * Schema for user notifications with real-time delivery.
 * Supports multiple channels: in-app, email, SMS, push.
 * =================================================================
 */

import mongoose, { Document, Model, Schema } from 'mongoose';
import { NOTIFICATION_TYPES, NotificationType } from '../constants/index.js';
import { baseSchemaOptions, addCommonIndexes } from './base.schema.js';

/**
 * Notification delivery channel
 */
export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'SMS' | 'PUSH';

/**
 * Notification document interface
 */
export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  channels: NotificationChannel[];
  // Delivery status per channel
  deliveryStatus: Array<{
    channel: NotificationChannel;
    status: 'PENDING' | 'SENT' | 'DELIVERED' | 'FAILED';
    sentAt?: Date;
    deliveredAt?: Date;
    failureReason?: string;
  }>;
  // Read status
  isRead: boolean;
  readAt?: Date;
  // Link/action
  actionUrl?: string;
  actionText?: string;
  // Metadata
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  expiresAt?: Date;
  // Related entities
  bookingId?: mongoose.Types.ObjectId;
  paymentId?: mongoose.Types.ObjectId;
  // Multi-tenant
  organizationId?: mongoose.Types.ObjectId;
  // Timestamps
  createdAt: Date;
  updatedAt: Date;

  // Instance methods
  markAsRead(): Promise<void>;
  markAsDelivered(channel: NotificationChannel): Promise<void>;
}

/**
 * Notification model static methods
 */
export interface INotificationModel extends Model<INotification> {
  findUnreadByUser(userId: string): Promise<INotification[]>;
  countUnread(userId: string): Promise<number>;
  markAllAsRead(userId: string): Promise<number>;
}

/**
 * Delivery status subdocument schema
 */
const deliveryStatusSchema = new Schema(
  {
    channel: {
      type: String,
      enum: ['IN_APP', 'EMAIL', 'SMS', 'PUSH'],
      required: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'SENT', 'DELIVERED', 'FAILED'],
      default: 'PENDING',
    },
    sentAt: Date,
    deliveredAt: Date,
    failureReason: String,
  },
  { _id: false }
);

/**
 * Notification Schema
 */
const notificationSchema = new Schema<INotification, INotificationModel>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: Object.values(NOTIFICATION_TYPES),
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: true,
      maxlength: 1000,
    },
    data: Schema.Types.Mixed,
    channels: [
      {
        type: String,
        enum: ['IN_APP', 'EMAIL', 'SMS', 'PUSH'],
      },
    ],
    deliveryStatus: [deliveryStatusSchema],
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: Date,
    actionUrl: String,
    actionText: String,
    priority: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'],
      default: 'MEDIUM',
    },
    expiresAt: {
      type: Date,
      index: true,
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      index: true,
    },
    paymentId: {
      type: Schema.Types.ObjectId,
      ref: 'Payment',
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: false, // Made optional for system-wide notifications
      index: true,
    },
  },
  baseSchemaOptions
);

// Apply schema enhancements
addCommonIndexes(notificationSchema);

// Compound indexes
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, type: 1, createdAt: -1 });
notificationSchema.index({ organizationId: 1, createdAt: -1 });

// TTL index for auto-cleanup of old notifications
notificationSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 90 * 24 * 60 * 60 } // 90 days
);

/**
 * Mark notification as read
 */
notificationSchema.methods['markAsRead'] = async function (): Promise<void> {
  if (!this.isRead) {
    this.isRead = true;
    this.readAt = new Date();
    await this.save();
  }
};

/**
 * Mark channel as delivered
 */
notificationSchema.methods['markAsDelivered'] = async function (
  channel: NotificationChannel
): Promise<void> {
  const status = this.deliveryStatus.find((s: { channel: string }) => s.channel === channel);
  if (status) {
    status.status = 'DELIVERED';
    status.deliveredAt = new Date();
    await this.save();
  }
};

/**
 * Find unread notifications for user
 */
notificationSchema.statics['findUnreadByUser'] = function (
  userId: string
): Promise<INotification[]> {
  return this.find({
    userId,
    isRead: false,
    $or: [{ expiresAt: { $gt: new Date() } }, { expiresAt: null }],
  })
    .sort({ createdAt: -1 })
    .limit(50);
};

/**
 * Count unread notifications
 */
notificationSchema.statics['countUnread'] = function (
  userId: string
): Promise<number> {
  return this.countDocuments({
    userId,
    isRead: false,
    $or: [{ expiresAt: { $gt: new Date() } }, { expiresAt: null }],
  });
};

/**
 * Mark all notifications as read for user
 */
notificationSchema.statics['markAllAsRead'] = async function (
  userId: string
): Promise<number> {
  const result = await this.updateMany(
    { userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return result.modifiedCount;
};

export const Notification = mongoose.model<INotification, INotificationModel>(
  'Notification',
  notificationSchema
);
export default Notification;
