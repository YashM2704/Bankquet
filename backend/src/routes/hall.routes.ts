/**
 * =================================================================
 * BANKQUET - HALL ROUTES
 * =================================================================
 * Banquet hall API endpoints.
 * =================================================================
 */

import { Router } from 'express';
import { hallController } from '../controllers/index.js';
import { authenticate, requireMinRole, authorize } from '../middleware/auth.middleware.js';
import { validate, schemas } from '../middleware/validation.middleware.js';
import { USER_ROLES, PERMISSIONS, HALL_TYPES, AMENITY_TYPES } from '../constants/index.js';
import { z } from 'zod';

const router = Router();

// Validation schemas - validate req.body directly
const createHallSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  hallType: z.enum(Object.values(HALL_TYPES) as [string, ...string[]]),
  capacity: z.object({
    minimum: z.number().min(1),
    maximum: z.number().min(1),
    seatingArrangements: z.array(z.object({
      type: z.string(),
      capacity: z.number(),
    })).optional(),
  }),
  dimensions: z.object({
    length: z.number().positive(),
    width: z.number().positive(),
    height: z.number().positive(),
    unit: z.enum(['feet', 'meters']),
  }),
  amenities: z.array(z.object({
    type: z.enum(Object.values(AMENITY_TYPES) as [string, ...string[]]),
    name: z.string(),
    description: z.string().optional(),
    isIncluded: z.boolean(),
    additionalCost: z.number().optional(),
  })),
  pricing: z.object({
    basePrice: z.number().positive(),
    pricePerPlate: z.number().optional(),
    minimumSpend: z.number().optional(),
    pricingTiers: z.array(z.object({
      name: z.string(),
      minGuests: z.number(),
      maxGuests: z.number(),
      pricePerPlate: z.number(),
    })).optional(),
  }),
  images: z.array(z.object({
    url: z.string().url(),
    caption: z.string().optional(),
    isPrimary: z.boolean().optional(),
  })).min(1, 'At least one image is required'),
  virtualTour: z.object({
    enabled: z.boolean(),
    panoramas: z.array(z.object({
      id: z.string(),
      url: z.string().url(),
      thumbnail: z.string().url().optional(),
      title: z.string(),
      position: z.object({
        x: z.number(),
        y: z.number(),
        z: z.number(),
      }),
      hotspots: z.array(z.object({
        id: z.string(),
        type: z.enum(['info', 'navigation']),
        position: z.object({
          yaw: z.number(),
          pitch: z.number(),
        }),
        targetPanoramaId: z.string().optional(),
        content: z.string().optional(),
      })).optional(),
    })).optional(),
    initialPanoramaId: z.string().optional(),
  }).optional(),
  address: z.object({
    street: z.string(),
    city: z.string(),
    state: z.string(),
    country: z.string(),
    postalCode: z.string(),
  }),
  location: z.object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number(), z.number()]), // [longitude, latitude]
  }),
  contactInfo: z.object({
    phone: z.string(),
    email: z.string().email(),
    whatsapp: z.string().optional(),
  }),
  policies: z.object({
    cancellation: z.string(),
    payment: z.string(),
    decorations: z.string(),
    catering: z.string(),
    alcohol: z.string(),
    music: z.string(),
    timings: z.object({
      checkIn: z.string(),
      checkOut: z.string(),
      decorationStart: z.string().optional(),
    }),
  }),
  organizationId: schemas.objectId,
});

const updateHallSchema = createHallSchema.partial();

const blockDatesSchema = z.object({
  dates: z.array(z.string().datetime()).min(1, 'At least one date is required'),
  reason: z.string().min(1, 'Reason is required'),
});

const unblockDatesSchema = z.object({
  dates: z.array(z.string().datetime()).min(1, 'At least one date is required'),
});

const toggleStatusSchema = z.object({
  isActive: z.boolean(),
});

// Public routes (no authentication required)
router.get('/', hallController.searchHalls.bind(hallController));
router.get('/popular', hallController.getPopularHalls.bind(hallController));
router.get('/:id', hallController.getHallById.bind(hallController));
router.get('/:id/availability', hallController.checkAvailability.bind(hallController));
router.get('/:id/calendar', hallController.getAvailabilityCalendar.bind(hallController));

// Protected routes (admin only)
router.post(
  '/',
  authenticate,
  authorize(PERMISSIONS.MANAGE_HALLS),
  validate(createHallSchema),
  hallController.createHall.bind(hallController)
);

router.put(
  '/:id',
  authenticate,
  authorize(PERMISSIONS.MANAGE_HALLS),
  validate(updateHallSchema),
  hallController.updateHall.bind(hallController)
);

router.delete(
  '/:id',
  authenticate,
  authorize(PERMISSIONS.MANAGE_HALLS),
  hallController.deleteHall.bind(hallController)
);

router.post(
  '/:id/block-dates',
  authenticate,
  authorize(PERMISSIONS.MANAGE_AVAILABILITY),
  validate(blockDatesSchema),
  hallController.blockDates.bind(hallController)
);

router.post(
  '/:id/unblock-dates',
  authenticate,
  authorize(PERMISSIONS.MANAGE_AVAILABILITY),
  validate(unblockDatesSchema),
  hallController.unblockDates.bind(hallController)
);

router.put(
  '/:id/status',
  authenticate,
  authorize(PERMISSIONS.MANAGE_HALLS),
  validate(toggleStatusSchema),
  hallController.toggleStatus.bind(hallController)
);

router.put(
  '/:id/virtual-tour',
  authenticate,
  authorize(PERMISSIONS.MANAGE_HALLS),
  hallController.updateVirtualTour.bind(hallController)
);

router.get(
  '/organization/:organizationId',
  authenticate,
  requireMinRole(USER_ROLES.ADMIN_1),
  hallController.getOrganizationHalls.bind(hallController)
);

export default router;
