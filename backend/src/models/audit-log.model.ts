/**
 * =================================================================
 * BANKQUET - AUDIT LOG MODEL
 * =================================================================
 * Immutable audit trail for compliance and security.
 * Logs all significant actions with user, IP, and timestamp.
 * =================================================================
 */

import mongoose, { Document, Model, Schema } from 'mongoose';
import { AUDIT_ACTIONS, AuditAction } from '../constants/index.js';

/**
 * Audit log document interface
 */
export interface IAuditLog extends Document {
  action: AuditAction;
  userId: mongoose.Types.ObjectId;
  userEmail: string;
  userRole: string;
  resourceType: string;
  resourceId?: mongoose.Types.ObjectId;
  description: string;
  changes?: {
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
  };
  metadata?: Record<string, unknown>;
  ipAddress: string;
  userAgent?: string;
  sessionId?: string;
  organizationId?: mongoose.Types.ObjectId;
  timestamp: Date;
  // Compliance fields
  isSystemAction: boolean;
  requiresReview: boolean;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  reviewNotes?: string;
}

/**
 * Audit log model static methods
 */
export interface IAuditLogModel extends Model<IAuditLog> {
  log(data: Partial<IAuditLog>): Promise<IAuditLog>;
  findByUser(userId: string, options?: { limit?: number; skip?: number }): Promise<IAuditLog[]>;
  findByResource(resourceType: string, resourceId: string): Promise<IAuditLog[]>;
  findByAction(action: AuditAction): Promise<IAuditLog[]>;
  getRecentActivity(organizationId: string, limit?: number): Promise<IAuditLog[]>;
}

/**
 * Audit Log Schema
 * Note: Audit logs are immutable - no updates or deletes
 */
const auditLogSchema = new Schema<IAuditLog, IAuditLogModel>(
  {
    action: {
      type: String,
      enum: Object.values(AUDIT_ACTIONS),
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    userEmail: {
      type: String,
      required: true,
    },
    userRole: {
      type: String,
      required: true,
    },
    resourceType: {
      type: String,
      required: true,
      index: true,
    },
    resourceId: {
      type: Schema.Types.ObjectId,
      index: true,
    },
    description: {
      type: String,
      required: true,
    },
    changes: {
      before: Schema.Types.Mixed,
      after: Schema.Types.Mixed,
    },
    metadata: Schema.Types.Mixed,
    ipAddress: {
      type: String,
      required: true,
    },
    userAgent: String,
    sessionId: String,
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      index: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
    isSystemAction: {
      type: Boolean,
      default: false,
    },
    requiresReview: {
      type: Boolean,
      default: false,
      index: true,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewedAt: Date,
    reviewNotes: String,
  },
  {
    timestamps: false, // Using custom timestamp field
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Indexes for common queries
auditLogSchema.index({ userId: 1, timestamp: -1 });
auditLogSchema.index({ resourceType: 1, resourceId: 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });
auditLogSchema.index({ organizationId: 1, timestamp: -1 });
auditLogSchema.index({ requiresReview: 1, reviewedAt: 1 });

// TTL index - auto-delete after 2 years (configurable)
// auditLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 63072000 });

/**
 * Static: Create audit log entry
 */
auditLogSchema.statics['log'] = async function (
  data: Partial<IAuditLog>
): Promise<IAuditLog> {
  const log = new this({
    ...data,
    timestamp: new Date(),
  });
  return log.save();
};

/**
 * Static: Find logs by user
 */
auditLogSchema.statics['findByUser'] = function (
  userId: string,
  options: { limit?: number; skip?: number } = {}
): Promise<IAuditLog[]> {
  const { limit = 100, skip = 0 } = options;
  return this.find({ userId })
    .sort({ timestamp: -1 })
    .skip(skip)
    .limit(limit);
};

/**
 * Static: Find logs by resource
 */
auditLogSchema.statics['findByResource'] = function (
  resourceType: string,
  resourceId: string
): Promise<IAuditLog[]> {
  return this.find({ resourceType, resourceId }).sort({ timestamp: -1 });
};

/**
 * Static: Find logs by action
 */
auditLogSchema.statics['findByAction'] = function (
  action: AuditAction
): Promise<IAuditLog[]> {
  return this.find({ action }).sort({ timestamp: -1 });
};

/**
 * Static: Get recent activity for organization
 */
auditLogSchema.statics['getRecentActivity'] = function (
  organizationId: string,
  limit: number = 50
): Promise<IAuditLog[]> {
  return this.find({ organizationId })
    .sort({ timestamp: -1 })
    .limit(limit)
    .populate('userId', 'firstName lastName email');
};

export const AuditLog = mongoose.model<IAuditLog, IAuditLogModel>(
  'AuditLog',
  auditLogSchema
);
export default AuditLog;
