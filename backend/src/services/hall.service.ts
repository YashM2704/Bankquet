/**
 * =================================================================
 * BANKQUET - HALL SERVICE
 * =================================================================
 * Business logic for banquet hall management.
 * Handles hall CRUD, availability, search, and 360° view config.
 * =================================================================
 */

import mongoose from 'mongoose';
import { BanquetHall, IBanquetHall, HallAvailability } from '../models/index.js';
import {
  NotFoundError,
  BadRequestError,
  ConflictError,
} from '../utils/errors.js';
import {
  HALL_TYPES,
  AMENITY_TYPES,
  AUDIT_ACTIONS,
} from '../constants/index.js';
import { logger, logAuditEvent } from '../utils/logger.js';
import { eventEmitter } from '../events/index.js';

/**
 * Hall creation input
 */
export interface CreateHallInput {
  name: string;
  description: string;
  hallType: string;
  capacity: {
    minimum: number;
    maximum: number;
    seatingArrangements: {
      type: string;
      capacity: number;
    }[];
  };
  dimensions: {
    length: number;
    width: number;
    height: number;
    unit: 'feet' | 'meters';
  };
  amenities: {
    type: string;
    name: string;
    description?: string;
    isIncluded: boolean;
    additionalCost?: number;
  }[];
  pricing: {
    basePrice: number;
    pricePerPlate?: number;
    minimumSpend?: number;
    pricingTiers?: {
      name: string;
      minGuests: number;
      maxGuests: number;
      pricePerPlate: number;
    }[];
    seasonalPricing?: {
      season: string;
      startDate: Date;
      endDate: Date;
      multiplier: number;
    }[];
  };
  images: {
    url: string;
    caption?: string;
    isPrimary?: boolean;
  }[];
  virtualTour?: {
    enabled: boolean;
    panoramas: {
      id: string;
      url: string;
      thumbnail?: string;
      title: string;
      position: { x: number; y: number; z: number };
      hotspots?: {
        id: string;
        type: 'info' | 'navigation';
        position: { yaw: number; pitch: number };
        targetPanoramaId?: string;
        content?: string;
      }[];
    }[];
    initialPanoramaId?: string;
  };
  address: {
    street: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
  };
  location: {
    type: 'Point';
    coordinates: [number, number]; // [longitude, latitude]
  };
  contactInfo: {
    phone: string;
    email: string;
    whatsapp?: string;
  };
  policies: {
    cancellation: string;
    payment: string;
    decorations: string;
    catering: string;
    alcohol: string;
    music: string;
    timings: {
      checkIn: string;
      checkOut: string;
      decorationStart?: string;
    };
  };
  organizationId: string;
  createdBy: string;
}

/**
 * Hall search filters
 */
export interface HallSearchFilters {
  city?: string;
  state?: string;
  hallType?: string;
  minCapacity?: number;
  maxCapacity?: number;
  minPrice?: number;
  maxPrice?: number;
  amenities?: string[];
  eventDate?: Date;
  nearLocation?: {
    longitude: number;
    latitude: number;
    maxDistanceKm: number;
  };
  organizationId?: string;
  isActive?: boolean;
}

/**
 * Pagination options
 */
export interface PaginationOptions {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

/**
 * Hall Service Class
 */
export class HallService {
  /**
   * Create a new banquet hall
   */
  async createHall(input: CreateHallInput): Promise<IBanquetHall> {
    const { organizationId, createdBy, ...hallData } = input;

    // Check for duplicate hall name in organization
    const existingHall = await BanquetHall.findOne({
      name: hallData.name,
      organizationId,
      isDeleted: false,
    });

    if (existingHall) {
      throw new ConflictError(`Hall with name "${hallData.name}" already exists`);
    }

    // Validate capacity
    if (hallData.capacity.minimum >= hallData.capacity.maximum) {
      throw new BadRequestError('Minimum capacity must be less than maximum capacity');
    }

    const hall = new BanquetHall({
      ...hallData,
      organizationId: new mongoose.Types.ObjectId(organizationId),
      isActive: true,
      isDeleted: false,
      averageRating: 0,
      totalReviews: 0,
      totalBookings: 0,
    });

    await hall.save();

    logAuditEvent(AUDIT_ACTIONS.HALL_CREATED, createdBy, {
      hallId: hall._id.toString(),
      hallName: hall.name,
      organizationId,
    });

    eventEmitter.emit('hall:created', {
      hallId: hall._id.toString(),
      hallName: hall.name,
      organizationId,
      action: 'created',
      updatedBy: createdBy,
    });

    logger.info(`Hall created: ${hall.name} (${hall._id})`);

    return hall;
  }

  /**
   * Update a banquet hall
   */
  async updateHall(
    hallId: string,
    updates: Partial<CreateHallInput>,
    updatedBy: string
  ): Promise<IBanquetHall> {
    const hall = await BanquetHall.findById(hallId);
    
    if (!hall || hall.isDeleted) {
      throw new NotFoundError('Hall');
    }

    // If updating name, check for duplicates
    if (updates.name && updates.name !== hall.name) {
      const existingHall = await BanquetHall.findOne({
        name: updates.name,
        organizationId: hall.organizationId,
        isDeleted: false,
        _id: { $ne: hallId },
      });

      if (existingHall) {
        throw new ConflictError(`Hall with name "${updates.name}" already exists`);
      }
    }

    // Track changes for audit
    const changes: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (JSON.stringify((hall as any)[key]) !== JSON.stringify(value)) {
        changes[key] = { old: (hall as any)[key], new: value };
      }
    }

    Object.assign(hall, updates);
    hall.updatedAt = new Date();
    await hall.save();

    logAuditEvent(AUDIT_ACTIONS.HALL_UPDATED, updatedBy, {
      hallId,
      changes,
    });

    eventEmitter.emit('hall:updated', {
      hallId: hall._id.toString(),
      hallName: hall.name,
      organizationId: hall.organizationId.toString(),
      action: 'updated',
      updatedBy,
      changes,
    });

    logger.info(`Hall updated: ${hall.name} (${hallId})`);

    return hall;
  }

  /**
   * Soft delete a hall
   */
  async deleteHall(hallId: string, deletedBy: string): Promise<void> {
    const hall = await BanquetHall.findById(hallId);
    
    if (!hall || hall.isDeleted) {
      throw new NotFoundError('Hall');
    }

    // Check for active bookings
    const activeBookings = await mongoose.model('Booking').countDocuments({
      'halls.hallId': hallId,
      status: { $nin: ['CANCELLED', 'COMPLETED', 'FINAL_REJECTED'] },
    });

    if (activeBookings > 0) {
      throw new BadRequestError(
        `Cannot delete hall with ${activeBookings} active booking(s)`
      );
    }

    hall.isDeleted = true;
    hall.isActive = false;
    hall.updatedAt = new Date();
    await hall.save();

    logAuditEvent(AUDIT_ACTIONS.HALL_DELETED, deletedBy, {
      hallId,
      hallName: hall.name,
    });

    logger.info(`Hall soft deleted: ${hall.name} (${hallId})`);
  }

  /**
   * Get hall by ID
   */
  async getHallById(hallId: string): Promise<IBanquetHall> {
    const hall = await BanquetHall.findById(hallId);
    
    if (!hall || hall.isDeleted) {
      throw new NotFoundError('Hall');
    }

    return hall;
  }

  /**
   * Search halls with filters
   */
  async searchHalls(
    filters: HallSearchFilters,
    pagination: PaginationOptions
  ): Promise<{
    halls: IBanquetHall[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    const query: any = { isDeleted: false };

    // Apply filters
    if (filters.isActive !== undefined) {
      query.isActive = filters.isActive;
    } else {
      query.isActive = true; // Default to active halls
    }

    if (filters.city) {
      query['location.city'] = new RegExp(filters.city, 'i');
    }

    if (filters.state) {
      query['location.state'] = new RegExp(filters.state, 'i');
    }

    if (filters.hallType) {
      query.hallType = filters.hallType;
    }

    if (filters.minCapacity) {
      query['capacity.maximum'] = { $gte: filters.minCapacity };
    }

    if (filters.maxCapacity) {
      query['capacity.minimum'] = { $lte: filters.maxCapacity };
    }

    if (filters.minPrice) {
      query['pricing.basePrice'] = { $gte: filters.minPrice };
    }

    if (filters.maxPrice) {
      query['pricing.basePrice'] = {
        ...query['pricing.basePrice'],
        $lte: filters.maxPrice,
      };
    }

    if (filters.amenities && filters.amenities.length > 0) {
      query['amenities.type'] = { $all: filters.amenities };
    }

    if (filters.organizationId) {
      query.organizationId = new mongoose.Types.ObjectId(filters.organizationId);
    }

    // Geospatial query for nearby halls
    if (filters.nearLocation) {
      query.location = {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [
              filters.nearLocation.longitude,
              filters.nearLocation.latitude,
            ],
          },
          $maxDistance: filters.nearLocation.maxDistanceKm * 1000, // Convert to meters
        },
      };
    }

    // Calculate pagination
    const { page, limit, sortBy = 'createdAt', sortOrder = 'desc' } = pagination;
    const skip = (page - 1) * limit;

    // Execute query with pagination
    const [halls, total] = await Promise.all([
      BanquetHall.find(query)
        .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
        .skip(skip)
        .limit(limit),
      BanquetHall.countDocuments(query),
    ]);

    // If eventDate is provided, filter out unavailable halls
    let filteredHalls = halls;
    if (filters.eventDate) {
      const unavailableHallIds = await this.getUnavailableHallIds(filters.eventDate);
      filteredHalls = halls.filter(
        (hall) => !unavailableHallIds.includes(hall._id.toString())
      );
    }

    return {
      halls: filteredHalls,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Get unavailable hall IDs for a specific date
   */
  private async getUnavailableHallIds(date: Date): Promise<string[]> {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const bookedSlots = await HallAvailability.find({
      date: { $gte: startOfDay, $lte: endOfDay },
      isBooked: true,
    }).select('hallId');

    return bookedSlots.map((slot) => slot.hallId.toString());
  }

  /**
   * Check hall availability for a date range
   */
  async checkAvailability(
    hallId: string,
    startDate: Date,
    endDate: Date
  ): Promise<{
    available: boolean;
    bookedDates: Date[];
    lockedDates: Date[];
  }> {
    const hall = await BanquetHall.findById(hallId);
    
    if (!hall || hall.isDeleted) {
      throw new NotFoundError('Hall');
    }

    const slots = await HallAvailability.find({
      hallId: new mongoose.Types.ObjectId(hallId),
      date: { $gte: startDate, $lte: endDate },
    });

    const bookedDates: Date[] = [];
    const lockedDates: Date[] = [];

    for (const slot of slots) {
      if (slot.isBooked) {
        bookedDates.push(slot.date);
      } else if (slot.isLocked && slot.lockExpiry && slot.lockExpiry > new Date()) {
        lockedDates.push(slot.date);
      }
    }

    return {
      available: bookedDates.length === 0 && lockedDates.length === 0,
      bookedDates,
      lockedDates,
    };
  }

  /**
   * Get hall availability calendar
   */
  async getAvailabilityCalendar(
    hallId: string,
    month: number,
    year: number
  ): Promise<{
    date: Date;
    status: 'available' | 'booked' | 'locked' | 'blocked';
    slots?: { startTime: string; endTime: string; status: string }[];
  }[]> {
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);

    const availabilityRecords = await HallAvailability.find({
      hallId: new mongoose.Types.ObjectId(hallId),
      date: { $gte: startDate, $lte: endDate },
    });

    // Create a map for quick lookup
    const availabilityMap = new Map<string, typeof availabilityRecords[0]>();
    for (const record of availabilityRecords) {
      availabilityMap.set(record.date.toISOString().split('T')[0], record);
    }

    // Generate calendar data
    const calendar = [];
    const currentDate = new Date(startDate);

    while (currentDate <= endDate) {
      const dateKey = currentDate.toISOString().split('T')[0];
      const record = availabilityMap.get(dateKey);

      let status: 'available' | 'booked' | 'locked' | 'blocked' = 'available';

      if (record) {
        if (record.isBooked) {
          status = 'booked';
        } else if (record.isLocked && record.lockExpiry && record.lockExpiry > new Date()) {
          status = 'locked';
        } else if (record.isBlocked) {
          status = 'blocked';
        }
      }

      calendar.push({
        date: new Date(currentDate),
        status,
        slots: record?.slots?.map((slot) => ({
          startTime: slot.startTime,
          endTime: slot.endTime,
          status: slot.status,
        })),
      });

      currentDate.setDate(currentDate.getDate() + 1);
    }

    return calendar;
  }

  /**
   * Block specific dates (for maintenance, etc.)
   */
  async blockDates(
    hallId: string,
    dates: Date[],
    reason: string,
    blockedBy: string
  ): Promise<void> {
    const hall = await BanquetHall.findById(hallId);
    
    if (!hall || hall.isDeleted) {
      throw new NotFoundError('Hall');
    }

    const operations = dates.map((date) => ({
      updateOne: {
        filter: {
          hallId: new mongoose.Types.ObjectId(hallId),
          date,
        },
        update: {
          $set: {
            isBlocked: true,
            blockReason: reason,
            blockedBy: new mongoose.Types.ObjectId(blockedBy),
            blockedAt: new Date(),
          },
        },
        upsert: true,
      },
    }));

    await HallAvailability.bulkWrite(operations);

    logAuditEvent(AUDIT_ACTIONS.HALL_UPDATED, blockedBy, {
      hallId,
      action: 'dates_blocked',
      dates: dates.map((d) => d.toISOString()),
      reason,
    });

    logger.info(`Blocked ${dates.length} date(s) for hall ${hallId}`);
  }

  /**
   * Unblock specific dates
   */
  async unblockDates(
    hallId: string,
    dates: Date[],
    unblockedBy: string
  ): Promise<void> {
    await HallAvailability.updateMany(
      {
        hallId: new mongoose.Types.ObjectId(hallId),
        date: { $in: dates },
        isBlocked: true,
      },
      {
        $set: {
          isBlocked: false,
          blockReason: null,
          blockedBy: null,
          blockedAt: null,
        },
      }
    );

    logAuditEvent(AUDIT_ACTIONS.HALL_UPDATED, unblockedBy, {
      hallId,
      action: 'dates_unblocked',
      dates: dates.map((d) => d.toISOString()),
    });

    logger.info(`Unblocked ${dates.length} date(s) for hall ${hallId}`);
  }

  /**
   * Toggle hall active status
   */
  async toggleHallStatus(
    hallId: string,
    isActive: boolean,
    updatedBy: string
  ): Promise<IBanquetHall> {
    const hall = await BanquetHall.findById(hallId);
    
    if (!hall || hall.isDeleted) {
      throw new NotFoundError('Hall');
    }

    hall.isActive = isActive;
    hall.updatedAt = new Date();
    await hall.save();

    const action = isActive ? 'activated' : 'deactivated';

    logAuditEvent(AUDIT_ACTIONS.HALL_UPDATED, updatedBy, {
      hallId,
      action,
    });

    eventEmitter.emit('hall:updated', {
      hallId: hall._id.toString(),
      hallName: hall.name,
      organizationId: hall.organizationId.toString(),
      action: isActive ? 'activated' : 'deactivated',
      updatedBy,
    });

    logger.info(`Hall ${action}: ${hall.name} (${hallId})`);

    return hall;
  }

  /**
   * Get halls by organization
   */
  async getOrganizationHalls(
    organizationId: string,
    includeInactive = false
  ): Promise<IBanquetHall[]> {
    const query: any = {
      organizationId: new mongoose.Types.ObjectId(organizationId),
      isDeleted: false,
    };

    if (!includeInactive) {
      query.isActive = true;
    }

    return BanquetHall.find(query).sort({ name: 1 });
  }

  /**
   * Update hall 360° virtual tour configuration
   */
  async updateVirtualTour(
    hallId: string,
    virtualTourConfig: CreateHallInput['virtualTour'],
    updatedBy: string
  ): Promise<IBanquetHall> {
    const hall = await BanquetHall.findById(hallId);
    
    if (!hall || hall.isDeleted) {
      throw new NotFoundError('Hall');
    }

    hall.virtualTour = virtualTourConfig as any;
    hall.updatedAt = new Date();
    await hall.save();

    logAuditEvent(AUDIT_ACTIONS.HALL_UPDATED, updatedBy, {
      hallId,
      action: 'virtual_tour_updated',
    });

    logger.info(`Virtual tour updated for hall: ${hall.name} (${hallId})`);

    return hall;
  }

  /**
   * Get popular halls
   */
  async getPopularHalls(limit = 10): Promise<IBanquetHall[]> {
    return BanquetHall.find({
      isActive: true,
      isDeleted: false,
    })
      .sort({ totalBookings: -1, averageRating: -1 })
      .limit(limit);
  }

  /**
   * Get halls by IDs
   */
  async getHallsByIds(hallIds: string[]): Promise<IBanquetHall[]> {
    return BanquetHall.find({
      _id: { $in: hallIds.map((id) => new mongoose.Types.ObjectId(id)) },
      isDeleted: false,
    });
  }
}

// Export singleton instance
export const hallService = new HallService();
export default hallService;
