/**
 * =================================================================
 * BANKQUET - HALL CONTROLLER
 * =================================================================
 * HTTP request handlers for banquet hall endpoints.
 * Handles hall CRUD, search, availability, and 360° configuration.
 * =================================================================
 */

import { Request, Response, NextFunction } from 'express';
import { hallService } from '../services/index.js';
import { HTTP_STATUS } from '../constants/index.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';

/**
 * Hall Controller Class
 */
export class HallController {
  /**
   * POST /api/halls
   * Create a new banquet hall (Admin only)
   */
  async createHall(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const createdBy = req.user!.id;
      const hallData = req.body;

      const hall = await hallService.createHall({
        ...hallData,
        createdBy,
      });

      res.status(HTTP_STATUS.CREATED).json({
        success: true,
        message: 'Hall created successfully',
        data: { hall },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/halls
   * Search halls with filters
   */
  async searchHalls(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const {
        page = '1',
        limit = '10',
        sortBy = 'createdAt',
        sortOrder = 'desc',
        city,
        state,
        hallType,
        minCapacity,
        maxCapacity,
        minPrice,
        maxPrice,
        amenities,
        eventDate,
        lng,
        lat,
        maxDistance,
      } = req.query;

      const filters: any = {};

      if (city) filters.city = city as string;
      if (state) filters.state = state as string;
      if (hallType) filters.hallType = hallType as string;
      if (minCapacity) filters.minCapacity = parseInt(minCapacity as string);
      if (maxCapacity) filters.maxCapacity = parseInt(maxCapacity as string);
      if (minPrice) filters.minPrice = parseFloat(minPrice as string);
      if (maxPrice) filters.maxPrice = parseFloat(maxPrice as string);
      if (amenities) filters.amenities = (amenities as string).split(',');
      if (eventDate) filters.eventDate = new Date(eventDate as string);

      if (lng && lat && maxDistance) {
        filters.nearLocation = {
          longitude: parseFloat(lng as string),
          latitude: parseFloat(lat as string),
          maxDistanceKm: parseFloat(maxDistance as string),
        };
      }

      const result = await hallService.searchHalls(filters, {
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc',
      });

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: {
          halls: result.halls,
          pagination: {
            page: result.page,
            limit: parseInt(limit as string),
            total: result.total,
            totalPages: result.totalPages,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/halls/popular
   * Get popular halls
   */
  async getPopularHalls(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { limit = '10' } = req.query;
      
      const halls = await hallService.getPopularHalls(parseInt(limit as string));

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { halls },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/halls/:id
   * Get hall by ID
   */
  async getHallById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;

      const hall = await hallService.getHallById(id);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { hall },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/halls/:id
   * Update a hall (Admin only)
   */
  async updateHall(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const updatedBy = req.user!.id;
      const updates = req.body;

      const hall = await hallService.updateHall(id, updates, updatedBy);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Hall updated successfully',
        data: { hall },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/halls/:id
   * Delete a hall (Admin only)
   */
  async deleteHall(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const deletedBy = req.user!.id;

      await hallService.deleteHall(id, deletedBy);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Hall deleted successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/halls/:id/availability
   * Check hall availability for a date range
   */
  async checkAvailability(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { startDate, endDate } = req.query;

      if (!startDate || !endDate) {
        res.status(HTTP_STATUS.BAD_REQUEST).json({
          success: false,
          message: 'startDate and endDate are required',
        });
        return;
      }

      const availability = await hallService.checkAvailability(
        id,
        new Date(startDate as string),
        new Date(endDate as string)
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: availability,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/halls/:id/calendar
   * Get availability calendar for a month
   */
  async getAvailabilityCalendar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { month, year } = req.query;

      const currentDate = new Date();
      const targetMonth = month ? parseInt(month as string) : currentDate.getMonth() + 1;
      const targetYear = year ? parseInt(year as string) : currentDate.getFullYear();

      const calendar = await hallService.getAvailabilityCalendar(
        id,
        targetMonth,
        targetYear
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: {
          month: targetMonth,
          year: targetYear,
          calendar,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/halls/:id/block-dates
   * Block specific dates (Admin only)
   */
  async blockDates(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const blockedBy = req.user!.id;
      const { dates, reason } = req.body;

      await hallService.blockDates(
        id,
        dates.map((d: string) => new Date(d)),
        reason,
        blockedBy
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Dates blocked successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/halls/:id/unblock-dates
   * Unblock specific dates (Admin only)
   */
  async unblockDates(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const unblockedBy = req.user!.id;
      const { dates } = req.body;

      await hallService.unblockDates(
        id,
        dates.map((d: string) => new Date(d)),
        unblockedBy
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Dates unblocked successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/halls/:id/status
   * Toggle hall active status (Admin only)
   */
  async toggleStatus(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const updatedBy = req.user!.id;
      const { isActive } = req.body;

      const hall = await hallService.toggleHallStatus(id, isActive, updatedBy);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: `Hall ${isActive ? 'activated' : 'deactivated'} successfully`,
        data: { hall },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/halls/:id/virtual-tour
   * Update 360° virtual tour configuration (Admin only)
   */
  async updateVirtualTour(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const updatedBy = req.user!.id;
      const virtualTourConfig = req.body;

      const hall = await hallService.updateVirtualTour(id, virtualTourConfig, updatedBy);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Virtual tour updated successfully',
        data: { hall },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/halls/organization/:organizationId
   * Get halls by organization (Admin only)
   */
  async getOrganizationHalls(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { organizationId } = req.params;
      const { includeInactive } = req.query;

      const halls = await hallService.getOrganizationHalls(
        organizationId,
        includeInactive === 'true'
      );

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { halls },
      });
    } catch (error) {
      next(error);
    }
  }
}

// Export singleton instance
export const hallController = new HallController();
export default hallController;
