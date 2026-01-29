/**
 * =================================================================
 * BANKQUET - BANQUET HALL MODEL
 * =================================================================
 * Schema for banquet halls with amenities, pricing, and 360° view.
 * Supports multi-tenant architecture for hall chains.
 * =================================================================
 */

import mongoose, { Document, Model, Schema } from 'mongoose';
import { 
  HALL_TYPES, 
  HallType, 
  AMENITY_TYPES, 
  AmenityType,
  SETUP_STYLES,
  SetupStyle,
  SERVICE_TYPES,
  ServiceType,
} from '../constants/index.js';
import { 
  baseSchemaOptions, 
  addSoftDelete, 
  addAuditFields,
  addCommonIndexes 
} from './base.schema.js';

/**
 * Amenity subdocument interface
 */
export interface IAmenity {
  type: AmenityType;
  name: string;
  description?: string;
  isIncluded: boolean;
  additionalCost?: number;
  icon?: string;
  // Position for 360° view hotspot
  hotspot?: {
    x: number;
    y: number;
    z: number;
  };
}

/**
 * Pricing structure interface
 */
export interface IPricing {
  basePrice: number;
  perPersonPrice?: number;
  minimumGuests?: number;
  maximumGuests?: number;
  peakSeasonMultiplier?: number;
  weekendMultiplier?: number;
  discountPercentage?: number;
  taxPercentage: number;
  // Price tiers for different capacities
  tiers?: Array<{
    minGuests: number;
    maxGuests: number;
    pricePerPerson: number;
  }>;
}

/**
 * Time slot interface
 */
export interface ITimeSlot {
  startTime: string; // HH:mm format
  endTime: string;   // HH:mm format
  name: string;      // e.g., "Morning", "Evening", "Full Day"
  priceMultiplier: number;
}

/**
 * Setup Style configuration with capacity info
 */
export interface ISetupConfig {
  style: SetupStyle;
  name: string;
  description: string;
  seatingCapacity: number;
  idealFor: string[];
  image?: string;
  panoramaUrl?: string;  // 360° view for this setup
}

/**
 * Service Type configuration
 */
export interface IServiceConfig {
  type: ServiceType;
  name: string;
  description: string;
  isAvailable: boolean;
  pricePerPerson?: number;
  minimumGuests?: number;
}

/**
 * 360° View configuration
 */
export interface I360ViewConfig {
  enabled: boolean;
  panoramaUrl: string;
  youtubeVideoId?: string;
  thumbnailUrl?: string;
  initialView?: {
    pitch: number;
    yaw: number;
    fov: number;
  };
  hotspots?: Array<{
    id: string;
    pitch: number;
    yaw: number;
    type: 'info' | 'navigation' | 'amenity';
    text: string;
    targetPanorama?: string;
    amenityType?: AmenityType;
  }>;
}

/**
 * Banquet Hall document interface
 */
export interface IBanquetHall extends Document {
  name: string;
  slug: string;
  description: string;
  shortDescription?: string;
  hallType: HallType;
  capacity: {
    minimum: number;
    maximum: number;
    seating: number;
    standing?: number;
  };
  dimensions?: {
    length: number;
    width: number;
    height: number;
    unit: 'feet' | 'meters';
  };
  // Setup styles available for this hall
  setupStyles: ISetupConfig[];
  // Service types available for this hall
  serviceTypes: IServiceConfig[];
  amenities: IAmenity[];
  pricing: IPricing;
  timeSlots: ITimeSlot[];
  images: Array<{
    url: string;
    alt?: string;
    isPrimary: boolean;
    order: number;
  }>;
  view360: I360ViewConfig;
  location: {
    address: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
    coordinates?: {
      type: 'Point';
      coordinates: [number, number]; // [longitude, latitude]
    };
  };
  contact: {
    phone?: string;
    email?: string;
    whatsapp?: string;
  };
  operatingHours: {
    dayOfWeek: number; // 0-6 (Sunday-Saturday)
    isOpen: boolean;
    openTime?: string;
    closeTime?: string;
  }[];
  policies: {
    cancellationPolicy?: string;
    refundPolicy?: string;
    decorationPolicy?: string;
    cateringPolicy?: string;
    musicPolicy?: string;
    alcoholPolicy?: string;
    additionalRules?: string[];
  };
  features: string[];
  tags: string[];
  rating?: {
    average: number;
    count: number;
  };
  isActive: boolean;
  isFeatured: boolean;
  organizationId: mongoose.Types.ObjectId;
  // Timestamps and audit
  createdAt: Date;
  updatedAt: Date;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  isDeleted: boolean;
  deletedAt?: Date;
}

/**
 * Hall model static methods
 */
export interface IBanquetHallModel extends Model<IBanquetHall> {
  findBySlug(slug: string): Promise<IBanquetHall | null>;
  findActiveHalls(filters?: Record<string, unknown>): Promise<IBanquetHall[]>;
  searchHalls(query: string): Promise<IBanquetHall[]>;
}

/**
 * Amenity subdocument schema
 */
const amenitySchema = new Schema<IAmenity>(
  {
    type: {
      type: String,
      enum: Object.values(AMENITY_TYPES),
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    isIncluded: {
      type: Boolean,
      default: true,
    },
    additionalCost: {
      type: Number,
      default: 0,
      min: 0,
    },
    icon: {
      type: String,
    },
    hotspot: {
      x: Number,
      y: Number,
      z: Number,
    },
  },
  { _id: false }
);

/**
 * Pricing subdocument schema
 */
const pricingSchema = new Schema<IPricing>(
  {
    basePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    perPersonPrice: {
      type: Number,
      min: 0,
    },
    minimumGuests: {
      type: Number,
      min: 1,
    },
    maximumGuests: {
      type: Number,
      min: 1,
    },
    peakSeasonMultiplier: {
      type: Number,
      default: 1,
      min: 1,
    },
    weekendMultiplier: {
      type: Number,
      default: 1,
      min: 1,
    },
    discountPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    taxPercentage: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    tiers: [
      {
        minGuests: { type: Number, required: true },
        maxGuests: { type: Number, required: true },
        pricePerPerson: { type: Number, required: true },
      },
    ],
  },
  { _id: false }
);

/**
 * Time slot subdocument schema
 */
const timeSlotSchema = new Schema<ITimeSlot>(
  {
    startTime: {
      type: String,
      required: true,
      match: /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/,
    },
    endTime: {
      type: String,
      required: true,
      match: /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    priceMultiplier: {
      type: Number,
      default: 1,
      min: 0,
    },
  },
  { _id: false }
);

/**
 * 360° View configuration schema
 */
const view360Schema = new Schema<I360ViewConfig>(
  {
    enabled: {
      type: Boolean,
      default: false,
    },
    panoramaUrl: {
      type: String,
    },
    youtubeVideoId: {
      type: String,
    },
    thumbnailUrl: {
      type: String,
    },
    initialView: {
      pitch: { type: Number, default: 0 },
      yaw: { type: Number, default: 0 },
      fov: { type: Number, default: 90 },
    },
    hotspots: [
      {
        id: { type: String, required: true },
        pitch: { type: Number, required: true },
        yaw: { type: Number, required: true },
        type: {
          type: String,
          enum: ['info', 'navigation', 'amenity'],
          required: true,
        },
        text: { type: String, required: true },
        targetPanorama: { type: String },
        amenityType: {
          type: String,
          enum: Object.values(AMENITY_TYPES),
        },
      },
    ],
  },
  { _id: false }
);

/**
 * Setup Style configuration schema
 */
const setupConfigSchema = new Schema<ISetupConfig>(
  {
    style: {
      type: String,
      enum: Object.values(SETUP_STYLES),
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    seatingCapacity: {
      type: Number,
      required: true,
      min: 1,
    },
    idealFor: [{
      type: String,
      trim: true,
    }],
    image: {
      type: String,
    },
    panoramaUrl: {
      type: String,  // 360° view specific to this setup
    },
  },
  { _id: false }
);

/**
 * Service Type configuration schema
 */
const serviceConfigSchema = new Schema<IServiceConfig>(
  {
    type: {
      type: String,
      enum: Object.values(SERVICE_TYPES),
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    pricePerPerson: {
      type: Number,
      min: 0,
    },
    minimumGuests: {
      type: Number,
      min: 1,
    },
  },
  { _id: false }
);

/**
 * Main Banquet Hall Schema
 */
const banquetHallSchema = new Schema<IBanquetHall, IBanquetHallModel>(
  {
    name: {
      type: String,
      required: [true, 'Hall name is required'],
      trim: true,
      maxlength: [100, 'Hall name cannot exceed 100 characters'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    shortDescription: {
      type: String,
      maxlength: [200, 'Short description cannot exceed 200 characters'],
    },
    hallType: {
      type: String,
      enum: Object.values(HALL_TYPES),
      required: true,
      index: true,
    },
    capacity: {
      minimum: { type: Number, required: true, min: 1 },
      maximum: { type: Number, required: true, min: 1 },
      seating: { type: Number, required: true, min: 1 },
      standing: { type: Number, min: 1 },
    },
    dimensions: {
      length: { type: Number, min: 0 },
      width: { type: Number, min: 0 },
      height: { type: Number, min: 0 },
      unit: { type: String, enum: ['feet', 'meters'], default: 'feet' },
    },
    setupStyles: {
      type: [setupConfigSchema],
      default: [],
    },
    serviceTypes: {
      type: [serviceConfigSchema],
      default: [],
    },
    amenities: [amenitySchema],
    pricing: {
      type: pricingSchema,
      required: true,
    },
    timeSlots: [timeSlotSchema],
    images: [
      {
        url: { type: String, required: true },
        alt: { type: String },
        isPrimary: { type: Boolean, default: false },
        order: { type: Number, default: 0 },
      },
    ],
    view360: {
      type: view360Schema,
      default: { enabled: false },
    },
    location: {
      address: { type: String, required: true },
      city: { type: String, required: true, index: true },
      state: { type: String, required: true },
      zipCode: { type: String, required: true },
      country: { type: String, required: true, default: 'India' },
      coordinates: {
        type: { type: String, enum: ['Point'], default: 'Point' },
        coordinates: {
          type: [Number],
          validate: {
            validator: (v: number[]) => v.length === 2,
            message: 'Coordinates must be [longitude, latitude]',
          },
        },
      },
    },
    contact: {
      phone: { type: String },
      email: { type: String, lowercase: true },
      whatsapp: { type: String },
    },
    operatingHours: [
      {
        dayOfWeek: { type: Number, min: 0, max: 6, required: true },
        isOpen: { type: Boolean, default: true },
        openTime: { type: String },
        closeTime: { type: String },
      },
    ],
    policies: {
      cancellationPolicy: { type: String },
      refundPolicy: { type: String },
      decorationPolicy: { type: String },
      cateringPolicy: { type: String },
      musicPolicy: { type: String },
      alcoholPolicy: { type: String },
      additionalRules: [{ type: String }],
    },
    features: [{ type: String, trim: true }],
    tags: [{ type: String, lowercase: true, trim: true }],
    rating: {
      average: { type: Number, default: 0, min: 0, max: 5 },
      count: { type: Number, default: 0, min: 0 },
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isFeatured: {
      type: Boolean,
      default: false,
      index: true,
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
addSoftDelete(banquetHallSchema);
addAuditFields(banquetHallSchema);
addCommonIndexes(banquetHallSchema);

// Geospatial index for location-based queries
banquetHallSchema.index({ 'location.coordinates': '2dsphere' });

// Text index for search
banquetHallSchema.index(
  {
    name: 'text',
    description: 'text',
    'location.city': 'text',
    tags: 'text',
  },
  {
    weights: { name: 10, description: 5, 'location.city': 8, tags: 3 },
    name: 'HallSearchIndex',
  }
);

// Compound indexes
banquetHallSchema.index({ organizationId: 1, isActive: 1 });
banquetHallSchema.index({ hallType: 1, isActive: 1 });
banquetHallSchema.index({ 'location.city': 1, isActive: 1 });
banquetHallSchema.index({ 'pricing.basePrice': 1 });
banquetHallSchema.index({ 'capacity.maximum': 1 });

/**
 * Pre-save hook to generate slug
 */
banquetHallSchema.pre('save', function (next) {
  if (this.isModified('name') && !this.slug) {
    this.slug = this.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }
  next();
});

/**
 * Static: Find by slug
 */
banquetHallSchema.statics['findBySlug'] = function (
  slug: string
): Promise<IBanquetHall | null> {
  return this.findOne({ slug, isActive: true });
};

/**
 * Static: Find active halls with filters
 */
banquetHallSchema.statics['findActiveHalls'] = function (
  filters: Record<string, unknown> = {}
): Promise<IBanquetHall[]> {
  return this.find({ ...filters, isActive: true });
};

/**
 * Static: Search halls
 */
banquetHallSchema.statics['searchHalls'] = function (
  query: string
): Promise<IBanquetHall[]> {
  return this.find(
    { $text: { $search: query }, isActive: true },
    { score: { $meta: 'textScore' } }
  ).sort({ score: { $meta: 'textScore' } });
};

export const BanquetHall = mongoose.model<IBanquetHall, IBanquetHallModel>(
  'BanquetHall',
  banquetHallSchema
);
export default BanquetHall;
