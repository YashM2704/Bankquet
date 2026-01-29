/**
 * =================================================================
 * BANKQUET - HALL AVAILABILITY MODEL
 * =================================================================
 * Schema for tracking hall availability and slot locking.
 * Supports real-time conflict detection and atomic locking.
 * =================================================================
 */

import mongoose, { Document, Model, Schema } from 'mongoose';
import { baseSchemaOptions, addCommonIndexes } from './base.schema.js';

/**
 * Time slot availability status
 */
export type SlotStatus = 'AVAILABLE' | 'LOCKED' | 'BOOKED' | 'BLOCKED';

/**
 * Locked slot interface
 */
export interface ILockedSlot {
  lockToken: string;
  lockedBy: mongoose.Types.ObjectId;
  lockedAt: Date;
  expiresAt: Date;
  bookingId?: mongoose.Types.ObjectId;
}

/**
 * Hall availability document interface
 */
export interface IHallAvailability extends Document {
  hallId: mongoose.Types.ObjectId;
  date: Date;
  timeSlot: {
    startTime: string;
    endTime: string;
    name: string;
  };
  status: SlotStatus;
  lock?: ILockedSlot;
  bookingId?: mongoose.Types.ObjectId;
  bookingNumber?: string;
  blockedReason?: string;
  blockedBy?: mongoose.Types.ObjectId;
  organizationId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;

  // Instance methods
  isAvailable(): boolean;
  isLocked(): boolean;
  isLockedBy(userId: mongoose.Types.ObjectId): boolean;
  acquireLock(userId: mongoose.Types.ObjectId, duration?: number): Promise<ILockedSlot | null>;
  releaseLock(userId: mongoose.Types.ObjectId): Promise<boolean>;
  confirmBooking(bookingId: mongoose.Types.ObjectId, bookingNumber: string): Promise<void>;
}

/**
 * Hall availability model static methods
 */
export interface IHallAvailabilityModel extends Model<IHallAvailability> {
  findAvailableSlots(
    hallId: string,
    startDate: Date,
    endDate: Date
  ): Promise<IHallAvailability[]>;
  checkAvailability(
    hallId: string,
    date: Date,
    timeSlotName: string
  ): Promise<IHallAvailability | null>;
  bulkLock(
    slots: Array<{
      hallId: string;
      date: Date;
      timeSlotName: string;
    }>,
    userId: string,
    duration?: number
  ): Promise<{ success: boolean; lockedSlots: IHallAvailability[]; failedSlots: Array<{ hallId: string; date: Date; timeSlotName: string; reason: string }> }>;
  releaseExpiredLocks(): Promise<number>;
}

/**
 * Locked slot subdocument schema
 */
const lockedSlotSchema = new Schema<ILockedSlot>(
  {
    lockToken: {
      type: String,
      required: true,
    },
    lockedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    lockedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
    },
  },
  { _id: false }
);

/**
 * Hall Availability Schema
 */
const hallAvailabilitySchema = new Schema<IHallAvailability, IHallAvailabilityModel>(
  {
    hallId: {
      type: Schema.Types.ObjectId,
      ref: 'BanquetHall',
      required: true,
      index: true,
    },
    date: {
      type: Date,
      required: true,
      index: true,
    },
    timeSlot: {
      startTime: { type: String, required: true },
      endTime: { type: String, required: true },
      name: { type: String, required: true },
    },
    status: {
      type: String,
      enum: ['AVAILABLE', 'LOCKED', 'BOOKED', 'BLOCKED'],
      default: 'AVAILABLE',
      index: true,
    },
    lock: lockedSlotSchema,
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      index: true,
    },
    bookingNumber: String,
    blockedReason: String,
    blockedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
  },
  baseSchemaOptions
);

// Apply schema enhancements
addCommonIndexes(hallAvailabilitySchema);

// Compound unique index to prevent duplicate slots
hallAvailabilitySchema.index(
  { hallId: 1, date: 1, 'timeSlot.name': 1 },
  { unique: true }
);

// Index for availability queries
hallAvailabilitySchema.index({ hallId: 1, date: 1, status: 1 });
hallAvailabilitySchema.index({ organizationId: 1, date: 1 });
hallAvailabilitySchema.index({ 'lock.expiresAt': 1 }, { sparse: true });

/**
 * Check if slot is available
 */
hallAvailabilitySchema.methods['isAvailable'] = function (): boolean {
  if (this.status !== 'AVAILABLE' && this.status !== 'LOCKED') {
    return false;
  }
  // If locked, check if lock has expired
  if (this.status === 'LOCKED' && this.lock) {
    return this.lock.expiresAt < new Date();
  }
  return this.status === 'AVAILABLE';
};

/**
 * Check if slot is currently locked
 */
hallAvailabilitySchema.methods['isLocked'] = function (): boolean {
  if (this.status !== 'LOCKED' || !this.lock) {
    return false;
  }
  return this.lock.expiresAt > new Date();
};

/**
 * Check if slot is locked by specific user
 */
hallAvailabilitySchema.methods['isLockedBy'] = function (
  userId: mongoose.Types.ObjectId
): boolean {
  if (!this.isLocked()) {
    return false;
  }
  return this.lock!.lockedBy.equals(userId);
};

/**
 * Acquire lock on slot
 */
hallAvailabilitySchema.methods['acquireLock'] = async function (
  userId: mongoose.Types.ObjectId,
  duration: number = 15 * 60 * 1000 // 15 minutes default
): Promise<ILockedSlot | null> {
  // Check if currently available or expired lock
  if (!this.isAvailable()) {
    return null;
  }

  const lockToken = new mongoose.Types.ObjectId().toString();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + duration);

  this.status = 'LOCKED';
  this.lock = {
    lockToken,
    lockedBy: userId,
    lockedAt: now,
    expiresAt,
  };

  await this.save();
  return this.lock;
};

/**
 * Release lock on slot
 */
hallAvailabilitySchema.methods['releaseLock'] = async function (
  userId: mongoose.Types.ObjectId
): Promise<boolean> {
  if (!this.lock || !this.lock.lockedBy.equals(userId)) {
    return false;
  }

  this.status = 'AVAILABLE';
  this.lock = undefined;
  await this.save();
  return true;
};

/**
 * Confirm booking and mark slot as booked
 */
hallAvailabilitySchema.methods['confirmBooking'] = async function (
  bookingId: mongoose.Types.ObjectId,
  bookingNumber: string
): Promise<void> {
  this.status = 'BOOKED';
  this.bookingId = bookingId;
  this.bookingNumber = bookingNumber;
  this.lock = undefined;
  await this.save();
};

/**
 * Find available slots for a hall in date range
 */
hallAvailabilitySchema.statics['findAvailableSlots'] = function (
  hallId: string,
  startDate: Date,
  endDate: Date
): Promise<IHallAvailability[]> {
  return this.find({
    hallId,
    date: { $gte: startDate, $lte: endDate },
    $or: [
      { status: 'AVAILABLE' },
      { status: 'LOCKED', 'lock.expiresAt': { $lt: new Date() } },
    ],
  }).sort({ date: 1, 'timeSlot.startTime': 1 });
};

/**
 * Check specific slot availability
 */
hallAvailabilitySchema.statics['checkAvailability'] = function (
  hallId: string,
  date: Date,
  timeSlotName: string
): Promise<IHallAvailability | null> {
  return this.findOne({
    hallId,
    date,
    'timeSlot.name': timeSlotName,
  });
};

/**
 * Bulk lock multiple slots atomically
 */
hallAvailabilitySchema.statics['bulkLock'] = async function (
  slots: Array<{
    hallId: string;
    date: Date;
    timeSlotName: string;
  }>,
  userId: string,
  duration: number = 15 * 60 * 1000
): Promise<{
  success: boolean;
  lockedSlots: IHallAvailability[];
  failedSlots: Array<{ hallId: string; date: Date; timeSlotName: string; reason: string }>;
}> {
  const lockedSlots: IHallAvailability[] = [];
  const failedSlots: Array<{ hallId: string; date: Date; timeSlotName: string; reason: string }> = [];

  // Use transaction for atomicity
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    for (const slot of slots) {
      const availability = await this.findOne({
        hallId: slot.hallId,
        date: slot.date,
        'timeSlot.name': slot.timeSlotName,
      }).session(session);

      if (!availability) {
        failedSlots.push({
          ...slot,
          reason: 'Slot not found',
        });
        continue;
      }

      if (!availability.isAvailable()) {
        failedSlots.push({
          ...slot,
          reason: 'Slot not available',
        });
        continue;
      }

      const lock = await availability.acquireLock(
        new mongoose.Types.ObjectId(userId),
        duration
      );
      
      if (lock) {
        lockedSlots.push(availability);
      } else {
        failedSlots.push({
          ...slot,
          reason: 'Failed to acquire lock',
        });
      }
    }

    // If any slots failed, rollback all locks
    if (failedSlots.length > 0) {
      await session.abortTransaction();
      return { success: false, lockedSlots: [], failedSlots };
    }

    await session.commitTransaction();
    return { success: true, lockedSlots, failedSlots: [] };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
};

/**
 * Release all expired locks
 */
hallAvailabilitySchema.statics['releaseExpiredLocks'] = async function (): Promise<number> {
  const result = await this.updateMany(
    {
      status: 'LOCKED',
      'lock.expiresAt': { $lt: new Date() },
    },
    {
      $set: { status: 'AVAILABLE' },
      $unset: { lock: 1 },
    }
  );
  return result.modifiedCount;
};

export const HallAvailability = mongoose.model<IHallAvailability, IHallAvailabilityModel>(
  'HallAvailability',
  hallAvailabilitySchema
);
export default HallAvailability;
