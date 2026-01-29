/**
 * =================================================================
 * BANKQUET - DATABASE SEED SCRIPT
 * =================================================================
 * Populates the database with initial data for development/testing.
 * Run with: npm run db:seed
 * =================================================================
 */

import 'dotenv/config';
import mongoose from 'mongoose';
import { User, BanquetHall, Booking } from '../models/index.js';
import { USER_ROLES, HALL_TYPES, AMENITY_TYPES, ROLE_PERMISSIONS, BOOKING_STATUS, SETUP_STYLES, SERVICE_TYPES } from '../constants/index.js';
import { logger } from '../utils/logger.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/bankquet';

/**
 * Sample users data
 * Admin Hierarchy (top to bottom):
 * - ADMIN_3: Top-level administrator (system admin + final approver)
 * - ADMIN_2: Payment verification manager
 * - ADMIN_1: Document verification admin
 * - CUSTOMER: Regular users
 */
const users = [
  {
    email: 'admin3@bankquet.com',
    password: 'Admin3@123',
    firstName: 'System',
    lastName: 'Administrator',
    phone: '+919876543210',
    role: USER_ROLES.ADMIN_3,
    permissions: [...ROLE_PERMISSIONS[USER_ROLES.ADMIN_3]],
    isEmailVerified: true,
    isPhoneVerified: true,
  },
  {
    email: 'admin1@bankquet.com',
    password: 'Admin1@123',
    firstName: 'Document',
    lastName: 'Verifier',
    phone: '+919876543211',
    role: USER_ROLES.ADMIN_1,
    permissions: [...ROLE_PERMISSIONS[USER_ROLES.ADMIN_1]],
    isEmailVerified: true,
    isPhoneVerified: true,
  },
  {
    email: 'admin2@bankquet.com',
    password: 'Admin2@123',
    firstName: 'Payment',
    lastName: 'Manager',
    phone: '+919876543212',
    role: USER_ROLES.ADMIN_2,
    permissions: [...ROLE_PERMISSIONS[USER_ROLES.ADMIN_2]],
    isEmailVerified: true,
    isPhoneVerified: true,
  },
  {
    email: 'customer@example.com',
    password: 'Customer@123',
    firstName: 'John',
    lastName: 'Doe',
    phone: '+919876543214',
    role: USER_ROLES.CUSTOMER,
    permissions: [...ROLE_PERMISSIONS[USER_ROLES.CUSTOMER]],
    isEmailVerified: true,
    isPhoneVerified: false,
  },
  {
    email: 'customer2@example.com',
    password: 'Customer@123',
    firstName: 'Jane',
    lastName: 'Smith',
    phone: '+919876543215',
    role: USER_ROLES.CUSTOMER,
    permissions: [...ROLE_PERMISSIONS[USER_ROLES.CUSTOMER]],
    isEmailVerified: true,
    isPhoneVerified: false,
  },
  {
    email: 'abc@example.com',
    password: 'Abc@1234',
    firstName: 'ABC',
    lastName: 'User',
    phone: '+919876543216',
    role: USER_ROLES.CUSTOMER,
    permissions: [...ROLE_PERMISSIONS[USER_ROLES.CUSTOMER]],
    isEmailVerified: true,
    isPhoneVerified: false,
  },
];

/**
 * Sample halls data - matches BanquetHall model schema
 * With comprehensive setup styles and service types
 */
const getHalls = (organizationId: mongoose.Types.ObjectId) => [
  {
    name: 'Grand Ballroom',
    slug: 'grand-ballroom',
    description: 'Our flagship ballroom featuring crystal chandeliers, marble floors, and a capacity for up to 1000 guests. Perfect for large weddings, corporate galas, and grand celebrations. Features a stunning 360° panoramic view setup with multiple configuration options.',
    shortDescription: 'Luxurious ballroom for grand celebrations',
    hallType: HALL_TYPES.WEDDING,
    capacity: {
      minimum: 200,
      maximum: 1000,
      seating: 700,
      standing: 1200,
    },
    dimensions: {
      length: 150,
      width: 100,
      height: 25,
      unit: 'feet' as const,
    },
    setupStyles: [
      {
        style: SETUP_STYLES.WEDDING,
        name: 'Wedding Style',
        description: 'Round tables scattered throughout the hall with family tables near the stage. Perfect for traditional wedding receptions with multiple courses.',
        seatingCapacity: 700,
        idealFor: ['Weddings', 'Engagement Parties', 'Anniversary Celebrations', 'Formal Dinners'],
        image: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3',
        panoramaUrl: 'https://example.com/panoramas/grand-ballroom-wedding.jpg',
      },
      {
        style: SETUP_STYLES.BANQUET_ROUNDS,
        name: 'Banquet Rounds',
        description: 'Traditional round table seating for formal dining events. Each table seats 8-10 guests with elegant centerpieces.',
        seatingCapacity: 600,
        idealFor: ['Gala Dinners', 'Awards Ceremonies', 'Charity Events'],
        image: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3',
        panoramaUrl: 'https://example.com/panoramas/grand-ballroom-rounds.jpg',
      },
      {
        style: SETUP_STYLES.THEATER,
        name: 'Theater Style',
        description: 'Rows of chairs facing the stage for maximum audience capacity. Ideal for performances and presentations.',
        seatingCapacity: 1000,
        idealFor: ['Concerts', 'Fashion Shows', 'Product Launches', 'Award Ceremonies'],
        image: 'https://images.unsplash.com/photo-1505236858219-8359eb29e329',
        panoramaUrl: 'https://example.com/panoramas/grand-ballroom-theater.jpg',
      },
      {
        style: SETUP_STYLES.COCKTAIL,
        name: 'Cocktail Style',
        description: 'High tables with standing room for networking events. Maximizes mingling space with scattered seating areas.',
        seatingCapacity: 1200,
        idealFor: ['Corporate Networking', 'Launch Parties', 'Cocktail Receptions'],
        image: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d',
        panoramaUrl: 'https://example.com/panoramas/grand-ballroom-cocktail.jpg',
      },
    ],
    serviceTypes: [
      {
        type: SERVICE_TYPES.BUFFET,
        name: 'Grand Buffet',
        description: 'Elaborate buffet spread with live cooking stations, multiple cuisines, and dedicated dessert counters.',
        isAvailable: true,
        pricePerPerson: 2500,
        minimumGuests: 200,
      },
      {
        type: SERVICE_TYPES.PLATED,
        name: 'Premium Plated Service',
        description: 'Elegant 5-course plated dinner service with dedicated waitstaff for each table.',
        isAvailable: true,
        pricePerPerson: 3500,
        minimumGuests: 100,
      },
      {
        type: SERVICE_TYPES.STATIONS,
        name: 'Live Food Stations',
        description: 'Interactive food stations with live cooking, including pasta, sushi, grill, and dessert bars.',
        isAvailable: true,
        pricePerPerson: 3000,
        minimumGuests: 150,
      },
    ],
    amenities: [
      { type: AMENITY_TYPES.AC, name: 'Central Air Conditioning', isIncluded: true },
      { type: AMENITY_TYPES.WIFI, name: 'High-Speed WiFi', isIncluded: true },
      { type: AMENITY_TYPES.PROJECTOR, name: '4K Laser Projector', isIncluded: true },
      { type: AMENITY_TYPES.SOUND_SYSTEM, name: 'JBL Professional Sound System', isIncluded: true },
      { type: AMENITY_TYPES.STAGE, name: 'Built-in Stage', isIncluded: true },
      { type: AMENITY_TYPES.CATERING, name: 'In-house Catering', isIncluded: false, additionalCost: 50000 },
      { type: AMENITY_TYPES.PARKING, name: 'Valet Parking (100 cars)', isIncluded: true },
      { type: AMENITY_TYPES.GREEN_ROOM, name: 'VIP Green Room', isIncluded: true },
    ],
    pricing: {
      basePrice: 500000,
      perPersonPrice: 1500,
      minimumGuests: 200,
      maximumGuests: 1000,
      peakSeasonMultiplier: 1.3,
      weekendMultiplier: 1.2,
      taxPercentage: 18,
      tiers: [
        { minGuests: 200, maxGuests: 400, pricePerPerson: 1500 },
        { minGuests: 401, maxGuests: 700, pricePerPerson: 1300 },
        { minGuests: 701, maxGuests: 1000, pricePerPerson: 1100 },
      ],
    },
    timeSlots: [
      { startTime: '10:00', endTime: '16:00', name: 'Day', priceMultiplier: 0.8 },
      { startTime: '18:00', endTime: '23:00', name: 'Evening', priceMultiplier: 1.0 },
      { startTime: '10:00', endTime: '23:00', name: 'Full Day', priceMultiplier: 1.5 },
    ],
    images: [
      { url: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3', alt: 'Grand Ballroom Overview', isPrimary: true, order: 1 },
      { url: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3', alt: 'Wedding Setup', isPrimary: false, order: 2 },
      { url: 'https://images.unsplash.com/photo-1505236858219-8359eb29e329', alt: 'Corporate Event Setup', isPrimary: false, order: 3 },
    ],
    view360: {
      enabled: true,
      panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      thumbnailUrl: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?w=200',
      initialView: { pitch: 0, yaw: 0, fov: 90 },
      hotspots: [
        { id: 'hs1', pitch: 0, yaw: 90, type: 'navigation' as const, text: 'View Stage', targetPanorama: 'stage' },
        { id: 'hs2', pitch: 10, yaw: -45, type: 'info' as const, text: 'Reception Area' },
        { id: 'hs3', pitch: -5, yaw: 180, type: 'amenity' as const, text: 'Bar Counter', amenityType: AMENITY_TYPES.CATERING },
      ],
    },
    location: {
      address: '123 Premium Avenue, Sector 5',
      city: 'Mumbai',
      state: 'Maharashtra',
      zipCode: '400001',
      country: 'India',
      coordinates: {
        type: 'Point' as const,
        coordinates: [72.8777, 19.0760],
      },
    },
    contact: {
      phone: '+912233445566',
      email: 'grandhall@bankquet.com',
      whatsapp: '+919876543200',
    },
    operatingHours: [
      { dayOfWeek: 0, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 1, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 2, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 3, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 4, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 5, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 6, isOpen: true, openTime: '09:00', closeTime: '23:00' },
    ],
    policies: {
      cancellationPolicy: 'Full refund if cancelled 30 days before event. 50% refund for 15-30 days. No refund for less than 15 days.',
      refundPolicy: '50% advance at booking. Remaining 50% one week before event.',
      decorationPolicy: 'External decorators allowed with prior approval. No nails or tape on walls.',
      cateringPolicy: 'In-house catering available. External caterers allowed with ₹50,000 corkage fee.',
      alcoholPolicy: 'Alcohol permitted with valid license. BYOB with corkage fee.',
      musicPolicy: 'Live music allowed until 10 PM. DJ permitted with noise compliance.',
    },
    organizationId,
    isActive: true,
    averageRating: 4.8,
    totalReviews: 156,
    totalBookings: 423,
  },
  {
    name: 'Crystal Conference Hall',
    slug: 'crystal-conference-hall',
    description: 'A modern conference facility equipped with state-of-the-art technology, perfect for corporate meetings, seminars, and workshops. Features video conferencing capabilities, breakout rooms, and multiple seating configurations.',
    shortDescription: 'State-of-the-art conference facility',
    hallType: HALL_TYPES.CONFERENCE,
    capacity: {
      minimum: 50,
      maximum: 200,
      seating: 150,
      standing: 200,
    },
    dimensions: {
      length: 60,
      width: 40,
      height: 15,
      unit: 'feet' as const,
    },
    setupStyles: [
      {
        style: SETUP_STYLES.BOARD_MEETING,
        name: 'Board Meeting Style',
        description: 'Long rectangular table with executive chairs arranged around it. Perfect for corporate board meetings and strategic discussions.',
        seatingCapacity: 30,
        idealFor: ['Board Meetings', 'Executive Discussions', 'Strategic Planning'],
        image: 'https://images.unsplash.com/photo-1431540015161-0bf868a2d407',
        panoramaUrl: 'https://pannellum.org/images/alma.jpg',
      },
      {
        style: SETUP_STYLES.LECTURE_TRAINING,
        name: 'Lecture Training Style',
        description: 'Two sections of columns with a partition gap for maximum seating. Ideal for training sessions and lectures.',
        seatingCapacity: 200,
        idealFor: ['Training Programs', 'Lectures', 'Seminars', 'Workshops'],
        image: 'https://images.unsplash.com/photo-1517502884422-41eaead166d4',
        panoramaUrl: 'https://pannellum.org/images/alma.jpg',
      },
      {
        style: SETUP_STYLES.SCHOOLROOM,
        name: 'Schoolroom Style',
        description: 'Rows of tables with chairs facing the presenter. Perfect for note-taking sessions and interactive workshops.',
        seatingCapacity: 150,
        idealFor: ['Training Workshops', 'Educational Sessions', 'Certification Programs'],
        image: 'https://images.unsplash.com/photo-1524178232363-1fb2b075b655',
        panoramaUrl: 'https://pannellum.org/images/alma.jpg',
      },
      {
        style: SETUP_STYLES.U_STYLE,
        name: 'U-Shape Style',
        description: 'Three tables arranged in a U-shape with chairs on the outer side. Facilitates discussion and presenter interaction.',
        seatingCapacity: 40,
        idealFor: ['Discussion Groups', 'Interactive Workshops', 'Panel Discussions'],
        image: 'https://images.unsplash.com/photo-1505373877841-8d25f7d46678',
        panoramaUrl: 'https://pannellum.org/images/alma.jpg',
      },
      {
        style: SETUP_STYLES.HOLLOW_SQUARE,
        name: 'Hollow Square Style',
        description: 'Tables joined in a square formation with hollow center. Enables face-to-face interaction among all participants.',
        seatingCapacity: 60,
        idealFor: ['Team Meetings', 'Negotiation Sessions', 'Collaborative Workshops'],
        image: 'https://images.unsplash.com/photo-1497366216548-37526070297c',
        panoramaUrl: 'https://pannellum.org/images/alma.jpg',
      },
    ],
    serviceTypes: [
      {
        type: SERVICE_TYPES.BUFFET,
        name: 'Working Lunch Buffet',
        description: 'Professional buffet service with healthy options, vegetarian and non-vegetarian choices.',
        isAvailable: true,
        pricePerPerson: 800,
        minimumGuests: 30,
      },
      {
        type: SERVICE_TYPES.RECEPTION,
        name: 'Tea & Snacks Service',
        description: 'Continuous tea, coffee, and light snacks throughout the event. Includes cookies, sandwiches, and fruit.',
        isAvailable: true,
        pricePerPerson: 300,
        minimumGuests: 20,
      },
      {
        type: SERVICE_TYPES.PLATED,
        name: 'Executive Plated Lunch',
        description: 'Three-course plated meal service with dedicated waitstaff. Perfect for smaller executive meetings.',
        isAvailable: true,
        pricePerPerson: 1200,
        minimumGuests: 10,
      },
    ],
    amenities: [
      { type: AMENITY_TYPES.AC, name: 'Central Air Conditioning', isIncluded: true },
      { type: AMENITY_TYPES.WIFI, name: 'Fiber Optic Internet', isIncluded: true },
      { type: AMENITY_TYPES.PROJECTOR, name: 'Dual 4K Projectors', isIncluded: true },
      { type: AMENITY_TYPES.SOUND_SYSTEM, name: 'Bose Conference System', isIncluded: true },
    ],
    pricing: {
      basePrice: 75000,
      perPersonPrice: 500,
      minimumGuests: 50,
      maximumGuests: 200,
      taxPercentage: 18,
    },
    timeSlots: [
      { startTime: '08:00', endTime: '13:00', name: 'Morning', priceMultiplier: 0.9 },
      { startTime: '14:00', endTime: '20:00', name: 'Afternoon', priceMultiplier: 1.0 },
      { startTime: '08:00', endTime: '20:00', name: 'Full Day', priceMultiplier: 1.6 },
    ],
    images: [
      { url: 'https://images.unsplash.com/photo-1431540015161-0bf868a2d407', alt: 'Conference Setup', isPrimary: true, order: 1 },
      { url: 'https://images.unsplash.com/photo-1517502884422-41eaead166d4', alt: 'Seminar Layout', isPrimary: false, order: 2 },
    ],
    view360: {
      enabled: true,
      panoramaUrl: 'https://pannellum.org/images/alma.jpg',
      thumbnailUrl: 'https://images.unsplash.com/photo-1431540015161-0bf868a2d407?w=200',
      initialView: { pitch: 0, yaw: 0, fov: 100 },
      hotspots: [
        { id: 'hs1', pitch: 0, yaw: 90, type: 'info' as const, text: 'Presentation Screen' },
        { id: 'hs2', pitch: 0, yaw: -90, type: 'info' as const, text: 'Whiteboard Area' },
      ],
    },
    location: {
      address: '123 Premium Avenue, Sector 5',
      city: 'Mumbai',
      state: 'Maharashtra',
      zipCode: '400001',
      country: 'India',
      coordinates: {
        type: 'Point' as const,
        coordinates: [72.8777, 19.0760],
      },
    },
    contact: {
      phone: '+912233445567',
      email: 'conference@bankquet.com',
    },
    operatingHours: [
      { dayOfWeek: 0, isOpen: false },
      { dayOfWeek: 1, isOpen: true, openTime: '08:00', closeTime: '20:00' },
      { dayOfWeek: 2, isOpen: true, openTime: '08:00', closeTime: '20:00' },
      { dayOfWeek: 3, isOpen: true, openTime: '08:00', closeTime: '20:00' },
      { dayOfWeek: 4, isOpen: true, openTime: '08:00', closeTime: '20:00' },
      { dayOfWeek: 5, isOpen: true, openTime: '08:00', closeTime: '20:00' },
      { dayOfWeek: 6, isOpen: true, openTime: '09:00', closeTime: '18:00' },
    ],
    policies: {
      cancellationPolicy: 'Full refund if cancelled 7 days before event. 50% refund for 3-7 days.',
      refundPolicy: 'Full payment at booking.',
      decorationPolicy: 'Corporate branding allowed.',
      cateringPolicy: 'In-house catering available. Tea/Coffee included.',
      alcoholPolicy: 'Not permitted.',
      musicPolicy: 'Background music only.',
    },
    organizationId,
    isActive: true,
    averageRating: 4.6,
    totalReviews: 89,
    totalBookings: 312,
  },
  {
    name: 'Garden Terrace',
    slug: 'garden-terrace',
    description: 'An elegant outdoor venue with lush greenery, perfect for cocktail parties, sangeet ceremonies, and intimate gatherings under the stars. Features beautiful landscaping, ambient lighting, and multiple setup options for any occasion.',
    shortDescription: 'Beautiful outdoor venue for special events',
    hallType: HALL_TYPES.PARTY,
    capacity: {
      minimum: 100,
      maximum: 500,
      seating: 300,
      standing: 500,
    },
    dimensions: {
      length: 200,
      width: 150,
      height: 0,
      unit: 'feet' as const,
    },
    setupStyles: [
      {
        style: SETUP_STYLES.HERRINGBONE,
        name: 'Herringbone Performance Style',
        description: 'Chairs arranged in diagonal rows facing the stage for optimal viewing of performances. Perfect for sangeet nights and cultural events.',
        seatingCapacity: 400,
        idealFor: ['Sangeet Ceremonies', 'Live Performances', 'Cultural Programs', 'Fashion Shows'],
        image: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3',
        panoramaUrl: 'https://pannellum.org/images/bma-1.jpg',
      },
      {
        style: SETUP_STYLES.COCKTAIL,
        name: 'Garden Cocktail Style',
        description: 'High tables and standing areas scattered throughout the garden. Perfect for networking and celebration parties.',
        seatingCapacity: 500,
        idealFor: ['Cocktail Parties', 'Engagement Celebrations', 'Birthday Parties', 'Farewell Events'],
        image: 'https://images.unsplash.com/photo-1529543544277-dab7f7959e21',
        panoramaUrl: 'https://pannellum.org/images/bma-1.jpg',
      },
      {
        style: SETUP_STYLES.BANQUET_ROUNDS,
        name: 'Garden Dinner Rounds',
        description: 'Round tables under the stars with elegant centerpieces and ambient lighting for outdoor dining.',
        seatingCapacity: 300,
        idealFor: ['Outdoor Dinners', 'Wedding Receptions', 'Anniversary Parties'],
        image: 'https://images.unsplash.com/photo-1519225421980-715cb0215aed',
        panoramaUrl: 'https://pannellum.org/images/bma-1.jpg',
      },
    ],
    serviceTypes: [
      {
        type: SERVICE_TYPES.BUFFET,
        name: 'Garden Buffet',
        description: 'Outdoor buffet stations with live counters and a variety of cuisines under canopy tents.',
        isAvailable: true,
        pricePerPerson: 1800,
        minimumGuests: 100,
      },
      {
        type: SERVICE_TYPES.RECEPTION,
        name: 'Cocktail Reception',
        description: 'Elegant passed appetizers and drinks service. Perfect for mingling events and celebrations.',
        isAvailable: true,
        pricePerPerson: 1200,
        minimumGuests: 50,
      },
      {
        type: SERVICE_TYPES.STATIONS,
        name: 'Live Food Stations',
        description: 'Multiple live cooking stations including BBQ, pasta, and dessert bars in the garden setting.',
        isAvailable: true,
        pricePerPerson: 2200,
        minimumGuests: 80,
      },
    ],
    amenities: [
      { type: AMENITY_TYPES.WIFI, name: 'Outdoor WiFi', isIncluded: true },
      { type: AMENITY_TYPES.SOUND_SYSTEM, name: 'Weatherproof Sound System', isIncluded: true },
      { type: AMENITY_TYPES.STAGE, name: 'Portable Stage', isIncluded: true },
      { type: AMENITY_TYPES.DECORATION, name: 'Decorative Fairy Lights', isIncluded: true },
      { type: AMENITY_TYPES.PARKING, name: 'Open Parking (150 cars)', isIncluded: true },
    ],
    pricing: {
      basePrice: 250000,
      perPersonPrice: 1200,
      minimumGuests: 100,
      maximumGuests: 500,
      weekendMultiplier: 1.25,
      taxPercentage: 18,
    },
    timeSlots: [
      { startTime: '16:00', endTime: '22:00', name: 'Evening', priceMultiplier: 1.0 },
      { startTime: '18:00', endTime: '23:59', name: 'Night', priceMultiplier: 1.2 },
    ],
    images: [
      { url: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3', alt: 'Garden Terrace Evening', isPrimary: true, order: 1 },
      { url: 'https://images.unsplash.com/photo-1529543544277-dab7f7959e21', alt: 'Cocktail Setup', isPrimary: false, order: 2 },
    ],
    view360: {
      enabled: true,
      panoramaUrl: 'https://pannellum.org/images/bma-1.jpg',
      thumbnailUrl: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?w=200',
      initialView: { pitch: -10, yaw: 0, fov: 100 },
      hotspots: [
        { id: 'hs1', pitch: 0, yaw: 45, type: 'info' as const, text: 'Stage Area' },
        { id: 'hs2', pitch: -10, yaw: -90, type: 'info' as const, text: 'Garden Seating' },
      ],
    },
    location: {
      address: '123 Premium Avenue, Sector 5',
      city: 'Mumbai',
      state: 'Maharashtra',
      zipCode: '400001',
      country: 'India',
      coordinates: {
        type: 'Point' as const,
        coordinates: [72.8777, 19.0760],
      },
    },
    contact: {
      phone: '+912233445568',
      email: 'garden@bankquet.com',
    },
    operatingHours: [
      { dayOfWeek: 0, isOpen: true, openTime: '16:00', closeTime: '23:59' },
      { dayOfWeek: 1, isOpen: true, openTime: '16:00', closeTime: '23:59' },
      { dayOfWeek: 2, isOpen: true, openTime: '16:00', closeTime: '23:59' },
      { dayOfWeek: 3, isOpen: true, openTime: '16:00', closeTime: '23:59' },
      { dayOfWeek: 4, isOpen: true, openTime: '16:00', closeTime: '23:59' },
      { dayOfWeek: 5, isOpen: true, openTime: '16:00', closeTime: '23:59' },
      { dayOfWeek: 6, isOpen: true, openTime: '16:00', closeTime: '23:59' },
    ],
    policies: {
      cancellationPolicy: 'Weather-dependent rescheduling available. Full refund for weather cancellations.',
      refundPolicy: '30% advance at booking.',
      decorationPolicy: 'Eco-friendly decorations preferred.',
      cateringPolicy: 'Live counters available.',
      alcoholPolicy: 'Permitted with license.',
      musicPolicy: 'Live band and DJ allowed until 10 PM.',
    },
    organizationId,
    isActive: true,
    averageRating: 4.9,
    totalReviews: 203,
    totalBookings: 567,
  },
  // ==================== DELHI ====================
  {
    name: 'Royal Palace Banquet',
    slug: 'royal-palace-banquet',
    description: 'An opulent banquet hall inspired by Mughal architecture, featuring intricate marble work, crystal chandeliers, and regal decor. Perfect for grand weddings and prestigious corporate events in the heart of Delhi.',
    shortDescription: 'Mughal-inspired luxury banquet hall',
    hallType: HALL_TYPES.WEDDING,
    capacity: {
      minimum: 300,
      maximum: 1200,
      seating: 900,
      standing: 1500,
    },
    dimensions: {
      length: 180,
      width: 120,
      height: 30,
      unit: 'feet' as const,
    },
    setupStyles: [
      {
        style: SETUP_STYLES.WEDDING,
        name: 'Royal Wedding Style',
        description: 'Grand wedding setup with ornate mandap, royal seating for families, and scattered round tables for guests. Features traditional Indian wedding decor.',
        seatingCapacity: 900,
        idealFor: ['Traditional Weddings', 'Royal Celebrations', 'Engagement Ceremonies'],
        image: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
      {
        style: SETUP_STYLES.BANQUET_ROUNDS,
        name: 'Imperial Banquet',
        description: 'Elegant round table arrangements with gold-accented chairs and royal centerpieces.',
        seatingCapacity: 800,
        idealFor: ['Gala Dinners', 'Awards Night', 'Corporate Celebrations'],
        image: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
      {
        style: SETUP_STYLES.THEATER,
        name: 'Grand Theater',
        description: 'Rows of premium seating facing the grand stage with state-of-the-art lighting.',
        seatingCapacity: 1200,
        idealFor: ['Award Ceremonies', 'Fashion Shows', 'Product Launches'],
        image: 'https://images.unsplash.com/photo-1505236858219-8359eb29e329',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
    ],
    serviceTypes: [
      {
        type: SERVICE_TYPES.BUFFET,
        name: 'Royal Feast Buffet',
        description: 'Lavish buffet with Mughlai cuisine, live counters, and 100+ dishes from across India.',
        isAvailable: true,
        pricePerPerson: 3000,
        minimumGuests: 300,
      },
      {
        type: SERVICE_TYPES.PLATED,
        name: 'Imperial Plated Service',
        description: '7-course plated dinner with personalized menu and butler service.',
        isAvailable: true,
        pricePerPerson: 4500,
        minimumGuests: 150,
      },
      {
        type: SERVICE_TYPES.STATIONS,
        name: 'Live Cuisine Stations',
        description: 'Interactive stations featuring live tandoor, chaat counter, pasta bar, and dessert stations.',
        isAvailable: true,
        pricePerPerson: 3500,
        minimumGuests: 200,
      },
    ],
    amenities: [
      { type: AMENITY_TYPES.AC, name: 'Centralized Climate Control', isIncluded: true },
      { type: AMENITY_TYPES.WIFI, name: 'High-Speed WiFi', isIncluded: true },
      { type: AMENITY_TYPES.PROJECTOR, name: 'LED Wall Display', isIncluded: true },
      { type: AMENITY_TYPES.SOUND_SYSTEM, name: 'Dolby Surround Sound', isIncluded: true },
      { type: AMENITY_TYPES.STAGE, name: 'Grand Stage with LED Backdrop', isIncluded: true },
      { type: AMENITY_TYPES.CATERING, name: 'In-house Royal Catering', isIncluded: false, additionalCost: 75000 },
      { type: AMENITY_TYPES.PARKING, name: 'Valet Parking (200 cars)', isIncluded: true },
      { type: AMENITY_TYPES.GREEN_ROOM, name: 'Royal Green Rooms (4)', isIncluded: true },
    ],
    pricing: {
      basePrice: 700000,
      perPersonPrice: 2000,
      minimumGuests: 300,
      maximumGuests: 1200,
      peakSeasonMultiplier: 1.4,
      weekendMultiplier: 1.25,
      taxPercentage: 18,
      tiers: [
        { minGuests: 300, maxGuests: 600, pricePerPerson: 2000 },
        { minGuests: 601, maxGuests: 900, pricePerPerson: 1800 },
        { minGuests: 901, maxGuests: 1200, pricePerPerson: 1600 },
      ],
    },
    timeSlots: [
      { startTime: '10:00', endTime: '16:00', name: 'Day', priceMultiplier: 0.8 },
      { startTime: '18:00', endTime: '23:00', name: 'Evening', priceMultiplier: 1.0 },
      { startTime: '10:00', endTime: '23:00', name: 'Full Day', priceMultiplier: 1.6 },
    ],
    images: [
      { url: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3', alt: 'Royal Palace Overview', isPrimary: true, order: 1 },
      { url: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3', alt: 'Wedding Setup', isPrimary: false, order: 2 },
    ],
    view360: {
      enabled: true,
      panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      thumbnailUrl: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?w=200',
      initialView: { pitch: 0, yaw: 0, fov: 90 },
      hotspots: [
        { id: 'hs1', pitch: 0, yaw: 90, type: 'info' as const, text: 'Royal Stage' },
        { id: 'hs2', pitch: 10, yaw: -45, type: 'info' as const, text: 'VIP Lounge' },
      ],
    },
    location: {
      address: '45 Connaught Place, Central Delhi',
      city: 'Delhi',
      state: 'Delhi',
      zipCode: '110001',
      country: 'India',
      coordinates: {
        type: 'Point' as const,
        coordinates: [77.2090, 28.6139],
      },
    },
    contact: {
      phone: '+911123456789',
      email: 'royal@bankquet.com',
      whatsapp: '+919876543201',
    },
    operatingHours: [
      { dayOfWeek: 0, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 1, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 2, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 3, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 4, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 5, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 6, isOpen: true, openTime: '09:00', closeTime: '23:00' },
    ],
    policies: {
      cancellationPolicy: 'Full refund if cancelled 45 days before event. 50% refund for 20-45 days. No refund for less than 20 days.',
      refundPolicy: '40% advance at booking. 30% one month before. Remaining 30% one week before event.',
      decorationPolicy: 'Premium decorators available. External decorators with approval.',
      cateringPolicy: 'In-house catering recommended. External caterers allowed with ₹100,000 fee.',
      alcoholPolicy: 'Full bar service available with valid license.',
      musicPolicy: 'Live band and DJ until 10 PM with sound compliance.',
    },
    organizationId,
    isActive: true,
    averageRating: 4.9,
    totalReviews: 287,
    totalBookings: 654,
  },
  // ==================== BANGALORE ====================
  {
    name: 'Tech Park Convention Center',
    slug: 'tech-park-convention-center',
    description: 'A cutting-edge convention center in the IT hub of India. Features smart technology integration, modular spaces, and modern amenities perfect for tech conferences, startup events, and corporate gatherings.',
    shortDescription: 'Modern tech-enabled convention center',
    hallType: HALL_TYPES.CONFERENCE,
    capacity: {
      minimum: 100,
      maximum: 800,
      seating: 600,
      standing: 1000,
    },
    dimensions: {
      length: 120,
      width: 80,
      height: 20,
      unit: 'feet' as const,
    },
    setupStyles: [
      {
        style: SETUP_STYLES.LECTURE_TRAINING,
        name: 'Tech Conference Style',
        description: 'Amphitheater-style seating with individual charging ports and screens for each seat.',
        seatingCapacity: 600,
        idealFor: ['Tech Conferences', 'Product Launches', 'Hackathons'],
        image: 'https://images.unsplash.com/photo-1517502884422-41eaead166d4',
        panoramaUrl: 'https://pannellum.org/images/alma.jpg',
      },
      {
        style: SETUP_STYLES.BOARD_MEETING,
        name: 'Executive Board Room',
        description: 'High-tech boardroom with video conferencing and smart displays.',
        seatingCapacity: 40,
        idealFor: ['Board Meetings', 'Investor Pitches', 'Strategy Sessions'],
        image: 'https://images.unsplash.com/photo-1431540015161-0bf868a2d407',
        panoramaUrl: 'https://pannellum.org/images/alma.jpg',
      },
      {
        style: SETUP_STYLES.SCHOOLROOM,
        name: 'Training Lab',
        description: 'Individual workstations with computers and projection for hands-on training.',
        seatingCapacity: 200,
        idealFor: ['Technical Training', 'Workshops', 'Certification Programs'],
        image: 'https://images.unsplash.com/photo-1524178232363-1fb2b075b655',
        panoramaUrl: 'https://pannellum.org/images/alma.jpg',
      },
      {
        style: SETUP_STYLES.COCKTAIL,
        name: 'Networking Space',
        description: 'Open floor with high tables and lounge areas for networking events.',
        seatingCapacity: 1000,
        idealFor: ['Startup Meetups', 'Networking Events', 'Demo Days'],
        image: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d',
        panoramaUrl: 'https://pannellum.org/images/alma.jpg',
      },
    ],
    serviceTypes: [
      {
        type: SERVICE_TYPES.BUFFET,
        name: 'Tech Fuel Buffet',
        description: 'Energy-boosting menu with healthy options, live counters, and international cuisine.',
        isAvailable: true,
        pricePerPerson: 1200,
        minimumGuests: 100,
      },
      {
        type: SERVICE_TYPES.RECEPTION,
        name: 'All-Day Refreshments',
        description: 'Continuous coffee bar, snacks, and beverages throughout the event.',
        isAvailable: true,
        pricePerPerson: 500,
        minimumGuests: 50,
      },
      {
        type: SERVICE_TYPES.PLATED,
        name: 'Executive Lunch',
        description: 'Premium three-course plated meal with dietary customization.',
        isAvailable: true,
        pricePerPerson: 1500,
        minimumGuests: 30,
      },
    ],
    amenities: [
      { type: AMENITY_TYPES.AC, name: 'Smart Climate Control', isIncluded: true },
      { type: AMENITY_TYPES.WIFI, name: 'Gigabit WiFi', isIncluded: true },
      { type: AMENITY_TYPES.PROJECTOR, name: 'Multiple 4K Projectors + LED Walls', isIncluded: true },
      { type: AMENITY_TYPES.SOUND_SYSTEM, name: 'Professional AV System', isIncluded: true },
      { type: AMENITY_TYPES.STAGE, name: 'Modular Stage System', isIncluded: true },
      { type: AMENITY_TYPES.PARKING, name: 'Covered Parking (300 cars)', isIncluded: true },
    ],
    pricing: {
      basePrice: 200000,
      perPersonPrice: 800,
      minimumGuests: 100,
      maximumGuests: 800,
      taxPercentage: 18,
    },
    timeSlots: [
      { startTime: '08:00', endTime: '13:00', name: 'Morning', priceMultiplier: 0.9 },
      { startTime: '14:00', endTime: '20:00', name: 'Afternoon', priceMultiplier: 1.0 },
      { startTime: '08:00', endTime: '20:00', name: 'Full Day', priceMultiplier: 1.7 },
    ],
    images: [
      { url: 'https://images.unsplash.com/photo-1517502884422-41eaead166d4', alt: 'Convention Center', isPrimary: true, order: 1 },
      { url: 'https://images.unsplash.com/photo-1431540015161-0bf868a2d407', alt: 'Board Room', isPrimary: false, order: 2 },
    ],
    view360: {
      enabled: true,
      panoramaUrl: 'https://pannellum.org/images/alma.jpg',
      thumbnailUrl: 'https://images.unsplash.com/photo-1517502884422-41eaead166d4?w=200',
      initialView: { pitch: 0, yaw: 0, fov: 100 },
      hotspots: [
        { id: 'hs1', pitch: 0, yaw: 90, type: 'info' as const, text: 'Main Stage' },
        { id: 'hs2', pitch: 0, yaw: -90, type: 'info' as const, text: 'Demo Area' },
      ],
    },
    location: {
      address: '123 Outer Ring Road, Whitefield',
      city: 'Bangalore',
      state: 'Karnataka',
      zipCode: '560066',
      country: 'India',
      coordinates: {
        type: 'Point' as const,
        coordinates: [77.7411, 12.9698],
      },
    },
    contact: {
      phone: '+918023456789',
      email: 'techpark@bankquet.com',
      whatsapp: '+919876543202',
    },
    operatingHours: [
      { dayOfWeek: 0, isOpen: false },
      { dayOfWeek: 1, isOpen: true, openTime: '07:00', closeTime: '22:00' },
      { dayOfWeek: 2, isOpen: true, openTime: '07:00', closeTime: '22:00' },
      { dayOfWeek: 3, isOpen: true, openTime: '07:00', closeTime: '22:00' },
      { dayOfWeek: 4, isOpen: true, openTime: '07:00', closeTime: '22:00' },
      { dayOfWeek: 5, isOpen: true, openTime: '07:00', closeTime: '22:00' },
      { dayOfWeek: 6, isOpen: true, openTime: '08:00', closeTime: '20:00' },
    ],
    policies: {
      cancellationPolicy: 'Full refund 14 days before. 50% refund 7-14 days before.',
      refundPolicy: 'Full payment at booking for corporate events.',
      decorationPolicy: 'Tech-themed and corporate branding allowed.',
      cateringPolicy: 'In-house catering included. Special dietary requirements accommodated.',
      alcoholPolicy: 'Not permitted during working hours.',
      musicPolicy: 'Background music only.',
    },
    organizationId,
    isActive: true,
    averageRating: 4.7,
    totalReviews: 156,
    totalBookings: 489,
  },
  // ==================== CHENNAI ====================
  {
    name: 'Marina Bay Celebrations',
    slug: 'marina-bay-celebrations',
    description: 'An elegant waterfront venue overlooking the Bay of Bengal. Features stunning sea views, traditional Tamil architecture, and modern amenities. Perfect for destination weddings and cultural celebrations.',
    shortDescription: 'Stunning waterfront celebration venue',
    hallType: HALL_TYPES.WEDDING,
    capacity: {
      minimum: 150,
      maximum: 700,
      seating: 500,
      standing: 800,
    },
    dimensions: {
      length: 130,
      width: 90,
      height: 22,
      unit: 'feet' as const,
    },
    setupStyles: [
      {
        style: SETUP_STYLES.WEDDING,
        name: 'Tamil Traditional Wedding',
        description: 'Traditional South Indian wedding setup with decorated mandapam, banana leaf serving areas, and family seating.',
        seatingCapacity: 500,
        idealFor: ['South Indian Weddings', 'Temple-style Ceremonies', 'Traditional Functions'],
        image: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3',
        panoramaUrl: 'https://pannellum.org/images/bma-1.jpg',
      },
      {
        style: SETUP_STYLES.BANQUET_ROUNDS,
        name: 'Bay View Dining',
        description: 'Round tables positioned for optimal sea views during dinner.',
        seatingCapacity: 400,
        idealFor: ['Reception Dinners', 'Anniversary Celebrations', 'Corporate Dinners'],
        image: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3',
        panoramaUrl: 'https://pannellum.org/images/bma-1.jpg',
      },
      {
        style: SETUP_STYLES.HERRINGBONE,
        name: 'Cultural Performance Setup',
        description: 'Angled seating for Bharatanatyam and classical music performances.',
        seatingCapacity: 600,
        idealFor: ['Classical Concerts', 'Dance Performances', 'Cultural Programs'],
        image: 'https://images.unsplash.com/photo-1505236858219-8359eb29e329',
        panoramaUrl: 'https://pannellum.org/images/bma-1.jpg',
      },
    ],
    serviceTypes: [
      {
        type: SERVICE_TYPES.BUFFET,
        name: 'South Indian Feast',
        description: 'Authentic South Indian cuisine with live dosa counter, Chettinad specialties, and traditional sweets.',
        isAvailable: true,
        pricePerPerson: 1800,
        minimumGuests: 150,
      },
      {
        type: SERVICE_TYPES.FAMILY_STYLE,
        name: 'Banana Leaf Service',
        description: 'Traditional banana leaf meal service with unlimited servings.',
        isAvailable: true,
        pricePerPerson: 1200,
        minimumGuests: 100,
      },
      {
        type: SERVICE_TYPES.STATIONS,
        name: 'Multi-Cuisine Stations',
        description: 'Live stations featuring South Indian, North Indian, and Continental cuisines.',
        isAvailable: true,
        pricePerPerson: 2200,
        minimumGuests: 200,
      },
    ],
    amenities: [
      { type: AMENITY_TYPES.AC, name: 'Sea-breeze + Air Conditioning', isIncluded: true },
      { type: AMENITY_TYPES.WIFI, name: 'High-Speed WiFi', isIncluded: true },
      { type: AMENITY_TYPES.PROJECTOR, name: '4K Projector', isIncluded: true },
      { type: AMENITY_TYPES.SOUND_SYSTEM, name: 'Premium Sound System', isIncluded: true },
      { type: AMENITY_TYPES.STAGE, name: 'Traditional Mandapam Stage', isIncluded: true },
      { type: AMENITY_TYPES.PARKING, name: 'Covered Parking (120 cars)', isIncluded: true },
      { type: AMENITY_TYPES.GREEN_ROOM, name: 'Bridal Suites (2)', isIncluded: true },
    ],
    pricing: {
      basePrice: 400000,
      perPersonPrice: 1400,
      minimumGuests: 150,
      maximumGuests: 700,
      peakSeasonMultiplier: 1.3,
      weekendMultiplier: 1.2,
      taxPercentage: 18,
      tiers: [
        { minGuests: 150, maxGuests: 350, pricePerPerson: 1400 },
        { minGuests: 351, maxGuests: 500, pricePerPerson: 1250 },
        { minGuests: 501, maxGuests: 700, pricePerPerson: 1100 },
      ],
    },
    timeSlots: [
      { startTime: '06:00', endTime: '12:00', name: 'Morning (Muhurtham)', priceMultiplier: 1.2 },
      { startTime: '18:00', endTime: '23:00', name: 'Evening', priceMultiplier: 1.0 },
      { startTime: '06:00', endTime: '23:00', name: 'Full Day', priceMultiplier: 1.8 },
    ],
    images: [
      { url: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3', alt: 'Marina Bay Hall', isPrimary: true, order: 1 },
      { url: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3', alt: 'Waterfront View', isPrimary: false, order: 2 },
    ],
    view360: {
      enabled: true,
      panoramaUrl: 'https://pannellum.org/images/bma-1.jpg',
      thumbnailUrl: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?w=200',
      initialView: { pitch: 0, yaw: 0, fov: 100 },
      hotspots: [
        { id: 'hs1', pitch: 0, yaw: 90, type: 'info' as const, text: 'Sea View' },
        { id: 'hs2', pitch: 0, yaw: -90, type: 'info' as const, text: 'Mandapam' },
      ],
    },
    location: {
      address: '78 Marina Beach Road, Mylapore',
      city: 'Chennai',
      state: 'Tamil Nadu',
      zipCode: '600004',
      country: 'India',
      coordinates: {
        type: 'Point' as const,
        coordinates: [80.2707, 13.0827],
      },
    },
    contact: {
      phone: '+914423456789',
      email: 'marina@bankquet.com',
      whatsapp: '+919876543203',
    },
    operatingHours: [
      { dayOfWeek: 0, isOpen: true, openTime: '05:00', closeTime: '23:00' },
      { dayOfWeek: 1, isOpen: true, openTime: '05:00', closeTime: '23:00' },
      { dayOfWeek: 2, isOpen: true, openTime: '05:00', closeTime: '23:00' },
      { dayOfWeek: 3, isOpen: true, openTime: '05:00', closeTime: '23:00' },
      { dayOfWeek: 4, isOpen: true, openTime: '05:00', closeTime: '23:00' },
      { dayOfWeek: 5, isOpen: true, openTime: '05:00', closeTime: '23:00' },
      { dayOfWeek: 6, isOpen: true, openTime: '05:00', closeTime: '23:00' },
    ],
    policies: {
      cancellationPolicy: 'Full refund 30 days before. 50% refund 15-30 days before.',
      refundPolicy: '50% advance at booking. Remaining before event.',
      decorationPolicy: 'Traditional and modern decorations available.',
      cateringPolicy: 'In-house South Indian catering specialists.',
      alcoholPolicy: 'Permitted with valid license in designated areas.',
      musicPolicy: 'Classical music and DJ allowed until 10 PM.',
    },
    organizationId,
    isActive: true,
    averageRating: 4.8,
    totalReviews: 198,
    totalBookings: 534,
  },
  // ==================== KOLKATA ====================
  {
    name: 'Heritage Palace Hall',
    slug: 'heritage-palace-hall',
    description: 'A heritage mansion converted into a grand banquet hall, featuring colonial architecture, vintage chandeliers, and Bengali craftsmanship. Perfect for traditional Bengali weddings and cultural celebrations.',
    shortDescription: 'Colonial heritage banquet hall',
    hallType: HALL_TYPES.WEDDING,
    capacity: {
      minimum: 200,
      maximum: 600,
      seating: 450,
      standing: 700,
    },
    dimensions: {
      length: 100,
      width: 70,
      height: 25,
      unit: 'feet' as const,
    },
    setupStyles: [
      {
        style: SETUP_STYLES.WEDDING,
        name: 'Bengali Wedding Style',
        description: 'Traditional Bengali wedding setup with decorated mandap, phool sajja, and ethnic seating arrangements.',
        seatingCapacity: 450,
        idealFor: ['Bengali Weddings', 'Biye Ceremonies', 'Reception', 'Annaprashan'],
        image: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
      {
        style: SETUP_STYLES.BANQUET_ROUNDS,
        name: 'Heritage Dining',
        description: 'Elegant round tables in the heritage setting with vintage crockery and decor.',
        seatingCapacity: 400,
        idealFor: ['Reception Dinners', 'Cultural Events', 'Anniversary Celebrations'],
        image: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
      {
        style: SETUP_STYLES.THEATER,
        name: 'Cultural Performance',
        description: 'Theater-style seating for Rabindra Sangeet and cultural performances.',
        seatingCapacity: 600,
        idealFor: ['Cultural Programs', 'Music Concerts', 'Theater Performances'],
        image: 'https://images.unsplash.com/photo-1505236858219-8359eb29e329',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
    ],
    serviceTypes: [
      {
        type: SERVICE_TYPES.BUFFET,
        name: 'Bengali Feast',
        description: 'Authentic Bengali cuisine with fish delicacies, sweets, and seasonal specialties.',
        isAvailable: true,
        pricePerPerson: 1600,
        minimumGuests: 150,
      },
      {
        type: SERVICE_TYPES.FAMILY_STYLE,
        name: 'Traditional Thali Service',
        description: 'Bengali thali service with unlimited courses and traditional presentation.',
        isAvailable: true,
        pricePerPerson: 1100,
        minimumGuests: 100,
      },
      {
        type: SERVICE_TYPES.PLATED,
        name: 'Heritage Plated Dinner',
        description: 'Elegant plated service with curated Bengali-Continental fusion menu.',
        isAvailable: true,
        pricePerPerson: 2000,
        minimumGuests: 50,
      },
    ],
    amenities: [
      { type: AMENITY_TYPES.AC, name: 'Centralized Air Conditioning', isIncluded: true },
      { type: AMENITY_TYPES.WIFI, name: 'High-Speed WiFi', isIncluded: true },
      { type: AMENITY_TYPES.PROJECTOR, name: 'HD Projector', isIncluded: true },
      { type: AMENITY_TYPES.SOUND_SYSTEM, name: 'Heritage Sound System', isIncluded: true },
      { type: AMENITY_TYPES.STAGE, name: 'Traditional Stage', isIncluded: true },
      { type: AMENITY_TYPES.PARKING, name: 'Parking (80 cars)', isIncluded: true },
      { type: AMENITY_TYPES.GREEN_ROOM, name: 'Bridal Chambers', isIncluded: true },
    ],
    pricing: {
      basePrice: 300000,
      perPersonPrice: 1200,
      minimumGuests: 200,
      maximumGuests: 600,
      peakSeasonMultiplier: 1.25,
      weekendMultiplier: 1.15,
      taxPercentage: 18,
      tiers: [
        { minGuests: 200, maxGuests: 350, pricePerPerson: 1200 },
        { minGuests: 351, maxGuests: 500, pricePerPerson: 1050 },
        { minGuests: 501, maxGuests: 600, pricePerPerson: 900 },
      ],
    },
    timeSlots: [
      { startTime: '10:00', endTime: '16:00', name: 'Day', priceMultiplier: 0.9 },
      { startTime: '18:00', endTime: '23:00', name: 'Evening', priceMultiplier: 1.0 },
      { startTime: '10:00', endTime: '23:00', name: 'Full Day', priceMultiplier: 1.5 },
    ],
    images: [
      { url: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3', alt: 'Heritage Hall', isPrimary: true, order: 1 },
      { url: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3', alt: 'Wedding Setup', isPrimary: false, order: 2 },
    ],
    view360: {
      enabled: true,
      panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      thumbnailUrl: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?w=200',
      initialView: { pitch: 0, yaw: 0, fov: 90 },
      hotspots: [
        { id: 'hs1', pitch: 0, yaw: 90, type: 'info' as const, text: 'Heritage Stage' },
        { id: 'hs2', pitch: 0, yaw: -90, type: 'info' as const, text: 'Colonial Gallery' },
      ],
    },
    location: {
      address: '56 Park Street, Central Kolkata',
      city: 'Kolkata',
      state: 'West Bengal',
      zipCode: '700016',
      country: 'India',
      coordinates: {
        type: 'Point' as const,
        coordinates: [88.3639, 22.5726],
      },
    },
    contact: {
      phone: '+913323456789',
      email: 'heritage@bankquet.com',
      whatsapp: '+919876543204',
    },
    operatingHours: [
      { dayOfWeek: 0, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 1, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 2, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 3, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 4, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 5, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 6, isOpen: true, openTime: '09:00', closeTime: '23:00' },
    ],
    policies: {
      cancellationPolicy: 'Full refund 30 days before. 60% refund 15-30 days before.',
      refundPolicy: '40% advance at booking. Remaining one week before.',
      decorationPolicy: 'Traditional and themed decorations available.',
      cateringPolicy: 'In-house Bengali catering specialists.',
      alcoholPolicy: 'Permitted with valid license.',
      musicPolicy: 'Live music and DJ allowed until 10 PM.',
    },
    organizationId,
    isActive: true,
    averageRating: 4.7,
    totalReviews: 167,
    totalBookings: 423,
  },
  // ==================== HYDERABAD ====================
  {
    name: 'Nizami Grand Palace',
    slug: 'nizami-grand-palace',
    description: 'Inspired by the grandeur of Nizam era, this palatial venue features stunning Indo-Saracenic architecture, sprawling lawns, and luxurious interiors. Perfect for royal weddings and high-profile celebrations.',
    shortDescription: 'Nizam-inspired palatial celebration venue',
    hallType: HALL_TYPES.WEDDING,
    capacity: {
      minimum: 250,
      maximum: 1000,
      seating: 750,
      standing: 1200,
    },
    dimensions: {
      length: 160,
      width: 110,
      height: 28,
      unit: 'feet' as const,
    },
    setupStyles: [
      {
        style: SETUP_STYLES.WEDDING,
        name: 'Nizami Wedding Style',
        description: 'Opulent wedding setup with Persian carpets, vintage furniture, and royal mandap inspired by Nizam heritage.',
        seatingCapacity: 750,
        idealFor: ['Royal Weddings', 'Nikah Ceremonies', 'Mehndi Functions', 'Engagement'],
        image: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
      {
        style: SETUP_STYLES.BANQUET_ROUNDS,
        name: 'Durbar Hall Dining',
        description: 'Grand round table setup with Bidri work centerpieces and royal ambiance.',
        seatingCapacity: 600,
        idealFor: ['Reception Dinners', 'Gala Events', 'Corporate Awards'],
        image: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
      {
        style: SETUP_STYLES.COCKTAIL,
        name: 'Palace Garden Party',
        description: 'Indoor-outdoor setup utilizing the palace lawns for standing receptions.',
        seatingCapacity: 1200,
        idealFor: ['Cocktail Parties', 'Sangeet Night', 'Launch Events'],
        image: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
      {
        style: SETUP_STYLES.THEATER,
        name: 'Royal Theater',
        description: 'Theater seating with ornate stage for cultural performances and ceremonies.',
        seatingCapacity: 1000,
        idealFor: ['Cultural Shows', 'Fashion Shows', 'Award Ceremonies'],
        image: 'https://images.unsplash.com/photo-1505236858219-8359eb29e329',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
    ],
    serviceTypes: [
      {
        type: SERVICE_TYPES.BUFFET,
        name: 'Nizami Feast',
        description: 'Legendary Hyderabadi cuisine featuring authentic Biryani, Haleem, kebabs, and Irani chai.',
        isAvailable: true,
        pricePerPerson: 2500,
        minimumGuests: 250,
      },
      {
        type: SERVICE_TYPES.PLATED,
        name: 'Royal Plated Service',
        description: '6-course meal served on traditional Bidri ware with personalized service.',
        isAvailable: true,
        pricePerPerson: 3500,
        minimumGuests: 100,
      },
      {
        type: SERVICE_TYPES.STATIONS,
        name: 'Live Nawabi Counters',
        description: 'Live biryani dum, kebab grill, paan counter, and traditional sweet stations.',
        isAvailable: true,
        pricePerPerson: 3000,
        minimumGuests: 200,
      },
    ],
    amenities: [
      { type: AMENITY_TYPES.AC, name: 'Palace Climate Control', isIncluded: true },
      { type: AMENITY_TYPES.WIFI, name: 'High-Speed WiFi', isIncluded: true },
      { type: AMENITY_TYPES.PROJECTOR, name: 'Giant LED Wall', isIncluded: true },
      { type: AMENITY_TYPES.SOUND_SYSTEM, name: 'Concert-grade Sound System', isIncluded: true },
      { type: AMENITY_TYPES.STAGE, name: 'Royal Stage with Backdrop', isIncluded: true },
      { type: AMENITY_TYPES.CATERING, name: 'In-house Nawabi Kitchen', isIncluded: false, additionalCost: 80000 },
      { type: AMENITY_TYPES.PARKING, name: 'Valet Parking (250 cars)', isIncluded: true },
      { type: AMENITY_TYPES.GREEN_ROOM, name: 'Royal Suites (5)', isIncluded: true },
      { type: AMENITY_TYPES.DECORATION, name: 'Traditional Floral Decoration', isIncluded: true },
    ],
    pricing: {
      basePrice: 600000,
      perPersonPrice: 1800,
      minimumGuests: 250,
      maximumGuests: 1000,
      peakSeasonMultiplier: 1.35,
      weekendMultiplier: 1.2,
      taxPercentage: 18,
      tiers: [
        { minGuests: 250, maxGuests: 500, pricePerPerson: 1800 },
        { minGuests: 501, maxGuests: 750, pricePerPerson: 1600 },
        { minGuests: 751, maxGuests: 1000, pricePerPerson: 1400 },
      ],
    },
    timeSlots: [
      { startTime: '10:00', endTime: '16:00', name: 'Day', priceMultiplier: 0.85 },
      { startTime: '18:00', endTime: '23:00', name: 'Evening', priceMultiplier: 1.0 },
      { startTime: '10:00', endTime: '23:00', name: 'Full Day', priceMultiplier: 1.6 },
    ],
    images: [
      { url: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3', alt: 'Nizami Palace', isPrimary: true, order: 1 },
      { url: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3', alt: 'Durbar Hall', isPrimary: false, order: 2 },
    ],
    view360: {
      enabled: true,
      panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      thumbnailUrl: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?w=200',
      initialView: { pitch: 0, yaw: 0, fov: 90 },
      hotspots: [
        { id: 'hs1', pitch: 0, yaw: 90, type: 'info' as const, text: 'Royal Stage' },
        { id: 'hs2', pitch: 0, yaw: -90, type: 'info' as const, text: 'Palace Gardens' },
      ],
    },
    location: {
      address: '89 Banjara Hills, Road No. 12',
      city: 'Hyderabad',
      state: 'Telangana',
      zipCode: '500034',
      country: 'India',
      coordinates: {
        type: 'Point' as const,
        coordinates: [78.4867, 17.3850],
      },
    },
    contact: {
      phone: '+914023456789',
      email: 'nizami@bankquet.com',
      whatsapp: '+919876543205',
    },
    operatingHours: [
      { dayOfWeek: 0, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 1, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 2, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 3, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 4, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 5, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 6, isOpen: true, openTime: '09:00', closeTime: '23:00' },
    ],
    policies: {
      cancellationPolicy: 'Full refund 45 days before. 50% refund 20-45 days before.',
      refundPolicy: '35% advance at booking. 35% one month before. 30% one week before.',
      decorationPolicy: 'Premium decoration packages available. External decorators with approval.',
      cateringPolicy: 'In-house Nawabi kitchen. External Halal caterers allowed.',
      alcoholPolicy: 'Full bar service available with valid license.',
      musicPolicy: 'Live ghazals, DJ, and band allowed until 10:30 PM.',
    },
    organizationId,
    isActive: true,
    averageRating: 4.9,
    totalReviews: 234,
    totalBookings: 512,
  },
  // ==================== PUNE ====================
  {
    name: 'Lavasa Lakeside Resort',
    slug: 'lavasa-lakeside-resort',
    description: 'A picturesque lakeside venue nestled in the hills near Pune. Features stunning valley views, modern amenities, and multiple indoor-outdoor spaces perfect for destination weddings and corporate retreats.',
    shortDescription: 'Scenic lakeside destination venue',
    hallType: HALL_TYPES.PARTY,
    capacity: {
      minimum: 100,
      maximum: 400,
      seating: 300,
      standing: 500,
    },
    dimensions: {
      length: 100,
      width: 70,
      height: 18,
      unit: 'feet' as const,
    },
    setupStyles: [
      {
        style: SETUP_STYLES.WEDDING,
        name: 'Lakeside Wedding',
        description: 'Romantic wedding setup with lake backdrop, floating decorations, and garden seating.',
        seatingCapacity: 300,
        idealFor: ['Destination Weddings', 'Intimate Ceremonies', 'Pre-wedding Functions'],
        image: 'https://images.unsplash.com/photo-1519225421980-715cb0215aed',
        panoramaUrl: 'https://pannellum.org/images/bma-1.jpg',
      },
      {
        style: SETUP_STYLES.COCKTAIL,
        name: 'Sunset Cocktails',
        description: 'High tables and lounge seating for lakeside cocktail parties with valley views.',
        seatingCapacity: 500,
        idealFor: ['Cocktail Parties', 'Sangeet', 'Bachelor/Bachelorette Parties'],
        image: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d',
        panoramaUrl: 'https://pannellum.org/images/bma-1.jpg',
      },
      {
        style: SETUP_STYLES.BANQUET_ROUNDS,
        name: 'Valley View Dining',
        description: 'Outdoor dining with round tables overlooking the valley and lake.',
        seatingCapacity: 250,
        idealFor: ['Wedding Receptions', 'Anniversary Dinners', 'Corporate Dinners'],
        image: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3',
        panoramaUrl: 'https://pannellum.org/images/bma-1.jpg',
      },
    ],
    serviceTypes: [
      {
        type: SERVICE_TYPES.BUFFET,
        name: 'Maharashtrian Spread',
        description: 'Authentic Maharashtrian cuisine with Puneri specials, vada pav station, and regional delicacies.',
        isAvailable: true,
        pricePerPerson: 1500,
        minimumGuests: 100,
      },
      {
        type: SERVICE_TYPES.RECEPTION,
        name: 'Hi-Tea Service',
        description: 'Elegant high tea with finger foods, hot beverages, and desserts.',
        isAvailable: true,
        pricePerPerson: 800,
        minimumGuests: 50,
      },
      {
        type: SERVICE_TYPES.STATIONS,
        name: 'Live BBQ & Grill',
        description: 'Lakeside BBQ stations with grilled delicacies, salads, and bonfire setup.',
        isAvailable: true,
        pricePerPerson: 2000,
        minimumGuests: 80,
      },
    ],
    amenities: [
      { type: AMENITY_TYPES.WIFI, name: 'Resort WiFi', isIncluded: true },
      { type: AMENITY_TYPES.SOUND_SYSTEM, name: 'Outdoor Sound System', isIncluded: true },
      { type: AMENITY_TYPES.STAGE, name: 'Floating Stage', isIncluded: true },
      { type: AMENITY_TYPES.DECORATION, name: 'Floral & Fairy Light Setup', isIncluded: true },
      { type: AMENITY_TYPES.PARKING, name: 'Resort Parking (100 cars)', isIncluded: true },
      { type: AMENITY_TYPES.GREEN_ROOM, name: 'Lake View Suites', isIncluded: true },
    ],
    pricing: {
      basePrice: 350000,
      perPersonPrice: 1300,
      minimumGuests: 100,
      maximumGuests: 400,
      peakSeasonMultiplier: 1.3,
      weekendMultiplier: 1.25,
      taxPercentage: 18,
      tiers: [
        { minGuests: 100, maxGuests: 200, pricePerPerson: 1300 },
        { minGuests: 201, maxGuests: 300, pricePerPerson: 1150 },
        { minGuests: 301, maxGuests: 400, pricePerPerson: 1000 },
      ],
    },
    timeSlots: [
      { startTime: '14:00', endTime: '19:00', name: 'Afternoon', priceMultiplier: 0.9 },
      { startTime: '17:00', endTime: '23:00', name: 'Evening', priceMultiplier: 1.0 },
      { startTime: '10:00', endTime: '23:00', name: 'Full Day', priceMultiplier: 1.6 },
    ],
    images: [
      { url: 'https://images.unsplash.com/photo-1519225421980-715cb0215aed', alt: 'Lakeside View', isPrimary: true, order: 1 },
      { url: 'https://images.unsplash.com/photo-1529543544277-dab7f7959e21', alt: 'Garden Setup', isPrimary: false, order: 2 },
    ],
    view360: {
      enabled: true,
      panoramaUrl: 'https://pannellum.org/images/bma-1.jpg',
      thumbnailUrl: 'https://images.unsplash.com/photo-1519225421980-715cb0215aed?w=200',
      initialView: { pitch: -5, yaw: 0, fov: 100 },
      hotspots: [
        { id: 'hs1', pitch: 0, yaw: 90, type: 'info' as const, text: 'Lake View' },
        { id: 'hs2', pitch: -10, yaw: -90, type: 'info' as const, text: 'Valley Vista' },
      ],
    },
    location: {
      address: '34 Lavasa Hill Station, Mulshi',
      city: 'Pune',
      state: 'Maharashtra',
      zipCode: '412112',
      country: 'India',
      coordinates: {
        type: 'Point' as const,
        coordinates: [73.5044, 18.4088],
      },
    },
    contact: {
      phone: '+912023456789',
      email: 'lavasa@bankquet.com',
      whatsapp: '+919876543206',
    },
    operatingHours: [
      { dayOfWeek: 0, isOpen: true, openTime: '10:00', closeTime: '23:00' },
      { dayOfWeek: 1, isOpen: true, openTime: '10:00', closeTime: '23:00' },
      { dayOfWeek: 2, isOpen: true, openTime: '10:00', closeTime: '23:00' },
      { dayOfWeek: 3, isOpen: true, openTime: '10:00', closeTime: '23:00' },
      { dayOfWeek: 4, isOpen: true, openTime: '10:00', closeTime: '23:00' },
      { dayOfWeek: 5, isOpen: true, openTime: '10:00', closeTime: '23:00' },
      { dayOfWeek: 6, isOpen: true, openTime: '10:00', closeTime: '23:00' },
    ],
    policies: {
      cancellationPolicy: 'Full refund 21 days before. Weather-based rescheduling available.',
      refundPolicy: '50% advance at booking. Remaining on arrival.',
      decorationPolicy: 'Eco-friendly decorations preferred. Full packages available.',
      cateringPolicy: 'In-house resort catering. Custom menus available.',
      alcoholPolicy: 'Full bar service available.',
      musicPolicy: 'Live music and DJ allowed until 10 PM.',
    },
    organizationId,
    isActive: true,
    averageRating: 4.8,
    totalReviews: 145,
    totalBookings: 378,
  },
  // ==================== JAIPUR ====================
  {
    name: 'Pink City Palace',
    slug: 'pink-city-palace',
    description: 'A majestic Rajasthani-themed venue featuring traditional haveli architecture, stunning jharokhas, and palatial interiors. Experience the royal heritage of Rajasthan with modern luxury amenities.',
    shortDescription: 'Rajasthani heritage palace venue',
    hallType: HALL_TYPES.WEDDING,
    capacity: {
      minimum: 200,
      maximum: 800,
      seating: 600,
      standing: 1000,
    },
    dimensions: {
      length: 140,
      width: 100,
      height: 26,
      unit: 'feet' as const,
    },
    setupStyles: [
      {
        style: SETUP_STYLES.WEDDING,
        name: 'Royal Rajasthani Wedding',
        description: 'Grand Rajasthani wedding setup with decorated mandap, traditional seating on gaddi, and royal elephant entrance option.',
        seatingCapacity: 600,
        idealFor: ['Destination Weddings', 'Royal Theme Weddings', 'Mehendi-Sangeet', 'Haldi Ceremony'],
        image: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
      {
        style: SETUP_STYLES.BANQUET_ROUNDS,
        name: 'Maharaja Feast',
        description: 'Opulent round table dining with brass thalis, royal centerpieces, and traditional Rajasthani decor.',
        seatingCapacity: 500,
        idealFor: ['Royal Dinners', 'Heritage Events', 'Cultural Celebrations'],
        image: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
      {
        style: SETUP_STYLES.COCKTAIL,
        name: 'Palace Courtyard Party',
        description: 'Standing cocktail setup in the palace courtyard with traditional folk performances.',
        seatingCapacity: 1000,
        idealFor: ['Cocktail Evenings', 'Sangeet Nights', 'Corporate Events'],
        image: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d',
        panoramaUrl: 'https://pannellum.org/images/cerro-toco-0.jpg',
      },
    ],
    serviceTypes: [
      {
        type: SERVICE_TYPES.BUFFET,
        name: 'Rajasthani Royal Feast',
        description: 'Authentic Rajasthani thali with dal baati churma, gatte ki sabzi, laal maas, and ghevar.',
        isAvailable: true,
        pricePerPerson: 2200,
        minimumGuests: 200,
      },
      {
        type: SERVICE_TYPES.FAMILY_STYLE,
        name: 'Traditional Thali Service',
        description: 'Served on brass thalis with unlimited Rajasthani delicacies.',
        isAvailable: true,
        pricePerPerson: 1600,
        minimumGuests: 150,
      },
      {
        type: SERVICE_TYPES.STATIONS,
        name: 'Heritage Food Stations',
        description: 'Live chaat, tandoor, Rajasthani sweets, and masala chai counters.',
        isAvailable: true,
        pricePerPerson: 2500,
        minimumGuests: 180,
      },
    ],
    amenities: [
      { type: AMENITY_TYPES.AC, name: 'Desert Cooler + AC', isIncluded: true },
      { type: AMENITY_TYPES.WIFI, name: 'High-Speed WiFi', isIncluded: true },
      { type: AMENITY_TYPES.PROJECTOR, name: 'LED Wall Display', isIncluded: true },
      { type: AMENITY_TYPES.SOUND_SYSTEM, name: 'Palace Sound System', isIncluded: true },
      { type: AMENITY_TYPES.STAGE, name: 'Royal Stage with Jhula', isIncluded: true },
      { type: AMENITY_TYPES.PARKING, name: 'Palace Parking (150 cars)', isIncluded: true },
      { type: AMENITY_TYPES.GREEN_ROOM, name: 'Royal Chambers (3)', isIncluded: true },
      { type: AMENITY_TYPES.DECORATION, name: 'Traditional Marigold Decor', isIncluded: true },
    ],
    pricing: {
      basePrice: 500000,
      perPersonPrice: 1600,
      minimumGuests: 200,
      maximumGuests: 800,
      peakSeasonMultiplier: 1.4,
      weekendMultiplier: 1.2,
      taxPercentage: 18,
      tiers: [
        { minGuests: 200, maxGuests: 400, pricePerPerson: 1600 },
        { minGuests: 401, maxGuests: 600, pricePerPerson: 1400 },
        { minGuests: 601, maxGuests: 800, pricePerPerson: 1200 },
      ],
    },
    timeSlots: [
      { startTime: '10:00', endTime: '16:00', name: 'Day', priceMultiplier: 0.85 },
      { startTime: '18:00', endTime: '23:00', name: 'Evening', priceMultiplier: 1.0 },
      { startTime: '10:00', endTime: '23:00', name: 'Full Day', priceMultiplier: 1.6 },
    ],
    images: [
      { url: '/images/halls/pink-city-palace.png', alt: 'Pink City Palace', isPrimary: true, order: 1 },
      { url: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3', alt: 'Palace Courtyard', isPrimary: false, order: 2 },
    ],
    view360: {
      enabled: true,
      panoramaUrl: '/images/halls/pink-city-palace.png',
      youtubeVideoId: 'K17xfqib0rE',
      thumbnailUrl: '/images/halls/pink-city-palace.png',
      initialView: { pitch: 0, yaw: 0, fov: 90 },
      hotspots: [
        { id: 'hs1', pitch: 0, yaw: 90, type: 'info' as const, text: 'Royal Stage' },
        { id: 'hs2', pitch: 0, yaw: -90, type: 'info' as const, text: 'Palace Garden' },
      ],
    },
    location: {
      address: '23 Amer Road, Near Jal Mahal',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302002',
      country: 'India',
      coordinates: {
        type: 'Point' as const,
        coordinates: [75.7873, 26.9124],
      },
    },
    contact: {
      phone: '+911412345678',
      email: 'pinkcity@bankquet.com',
      whatsapp: '+919876543207',
    },
    operatingHours: [
      { dayOfWeek: 0, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 1, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 2, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 3, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 4, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 5, isOpen: true, openTime: '09:00', closeTime: '23:00' },
      { dayOfWeek: 6, isOpen: true, openTime: '09:00', closeTime: '23:00' },
    ],
    policies: {
      cancellationPolicy: 'Full refund 30 days before. 50% refund 15-30 days before.',
      refundPolicy: '40% advance at booking. 30% one month before. 30% one week before.',
      decorationPolicy: 'Traditional Rajasthani decorators available. External with approval.',
      cateringPolicy: 'In-house Rajasthani kitchen. Special dietary accommodated.',
      alcoholPolicy: 'Full bar service with valid license.',
      musicPolicy: 'Folk music, DJ, and live band until 10 PM.',
    },
    organizationId,
    isActive: true,
    averageRating: 4.9,
    totalReviews: 276,
    totalBookings: 489,
  },
];

/**
 * Generate sample bookings at different workflow stages
 * Uses the correct IBooking schema with halls array, stateHistory, etc.
 * 
 * Actual BOOKING_STATUS values:
 * - ACTION_PENDING: Initial state - awaiting document submission/verification
 * - DOCUMENT_CHANGE_REQUESTED: Admin1 requested document changes
 * - DOCUMENT_REJECTED: Admin1 rejected documents permanently (TERMINAL)
 * - DOC_APPROVED: Admin1 approved documents, forwarded to Admin2
 * - PAYMENT_REQUESTED: Admin2 verified availability, requesting payment
 * - PAYMENT_PENDING: Customer initiated payment, awaiting verification
 * - PAYMENT_VERIFIED: Admin2 verified payment, forwarded to Admin3
 * - FINAL_APPROVED: Admin3 final approval (TERMINAL - success)
 * - FINAL_REJECTED: Admin3 final rejection (TERMINAL - failure)
 */
const getBookings = (
  customers: mongoose.Document[],
  halls: mongoose.Document[],
  organizationId: mongoose.Types.ObjectId
) => {
  const customer1 = customers.find((u: any) => u.email === 'customer@example.com') as any;
  const customer2 = customers.find((u: any) => u.email === 'customer2@example.com') as any;
  const admin1 = customers.find((u: any) => u.role === USER_ROLES.ADMIN_1) as any;
  const admin2 = customers.find((u: any) => u.role === USER_ROLES.ADMIN_2) as any;
  const admin3 = customers.find((u: any) => u.role === USER_ROLES.ADMIN_3) as any;

  const hall1 = halls[0] as any;
  const hall2 = halls[1] as any;
  const hall3 = halls[2] as any;

  const futureDate = (days: number) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    date.setHours(0, 0, 0, 0);
    return date;
  };

  const pastDate = (days: number) => {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return date;
  };

  const generateBookingNumber = (index: number) => `BKQ${Date.now()}${index.toString().padStart(4, '0')}`;

  return [
    // ============================================
    // STAGE 1: For ADMIN1 - Document Verification
    // ============================================

    // Booking 1: ACTION_PENDING - Waiting for Admin1 to review documents
    {
      bookingNumber: generateBookingNumber(1),
      customerId: customer1._id,
      customerName: 'Rajesh Singh',
      customerEmail: 'customer@example.com',
      customerPhone: '+919876543214',
      organizationId,
      eventType: 'WEDDING',
      eventName: 'Singh Wedding Reception',
      eventDescription: 'Grand wedding reception for 500 guests',
      specialRequests: 'Vegetarian menu only, live band required',
      halls: [{
        hallId: hall1._id,
        hallName: hall1.name,
        date: futureDate(30),
        timeSlot: { startTime: '18:00', endTime: '23:00', name: 'Evening' },
        guestCount: 500,
        basePrice: 150000,
        additionalCharges: [{ description: 'Decoration', amount: 25000 }],
        discount: 0,
        subtotal: 175000,
      }],
      documents: [
        {
          type: 'ID_PROOF',
          name: 'Aadhar Card',
          url: '/uploads/docs/aadhar_singh.pdf',
          uploadedAt: pastDate(1),
          status: 'PENDING',
        },
      ],
      status: BOOKING_STATUS.ACTION_PENDING,
      stateHistory: [],
      pricing: {
        subtotal: 175000,
        taxPercentage: 18,
        taxAmount: 31500,
        totalAmount: 206500,
        paidAmount: 0,
        dueAmount: 206500,
      },
    },

    // Booking 2: ACTION_PENDING - Another booking for Admin1 review
    {
      bookingNumber: generateBookingNumber(2),
      customerId: customer1._id,
      customerName: 'John Doe',
      customerEmail: 'customer@example.com',
      customerPhone: '+919876543214',
      organizationId,
      eventType: 'CORPORATE_EVENT',
      eventName: 'TechCorp Annual Conference',
      eventDescription: 'Annual corporate conference with presentations',
      specialRequests: 'Need projector and sound system',
      halls: [{
        hallId: hall2._id,
        hallName: hall2.name,
        date: futureDate(45),
        timeSlot: { startTime: '09:00', endTime: '17:00', name: 'Full Day' },
        guestCount: 200,
        basePrice: 80000,
        additionalCharges: [{ description: 'AV Equipment', amount: 15000 }],
        discount: 5000,
        subtotal: 90000,
      }],
      documents: [
        {
          type: 'ID_PROOF',
          name: 'PAN Card',
          url: '/uploads/docs/pan_doe.pdf',
          uploadedAt: pastDate(2),
          status: 'PENDING',
        },
        {
          type: 'COMPANY_REGISTRATION',
          name: 'Company Certificate',
          url: '/uploads/docs/company_cert.pdf',
          uploadedAt: pastDate(2),
          status: 'PENDING',
        },
      ],
      status: BOOKING_STATUS.ACTION_PENDING,
      stateHistory: [],
      pricing: {
        subtotal: 90000,
        taxPercentage: 18,
        taxAmount: 16200,
        totalAmount: 106200,
        paidAmount: 0,
        dueAmount: 106200,
      },
    },

    // Booking 3: DOCUMENT_CHANGE_REQUESTED - Admin1 asked for better documents
    {
      bookingNumber: generateBookingNumber(3),
      customerId: customer2._id,
      customerName: 'Jane Smith',
      customerEmail: 'customer2@example.com',
      customerPhone: '+919876543215',
      organizationId,
      eventType: 'BIRTHDAY',
      eventName: 'Priya 50th Birthday Celebration',
      eventDescription: 'Milestone birthday party',
      specialRequests: 'Photo booth setup required',
      halls: [{
        hallId: hall1._id,
        hallName: hall1.name,
        date: futureDate(20),
        timeSlot: { startTime: '19:00', endTime: '23:00', name: 'Evening' },
        guestCount: 150,
        basePrice: 75000,
        additionalCharges: [],
        discount: 0,
        subtotal: 75000,
      }],
      documents: [
        {
          type: 'ID_PROOF',
          name: 'Passport (Blurry)',
          url: '/uploads/docs/passport_blurry.pdf',
          uploadedAt: pastDate(3),
          status: 'CHANGE_REQUESTED',
          changeRequestReason: 'Image is blurry, please upload a clearer copy',
        },
      ],
      status: BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED,
      stateHistory: [
        {
          fromState: BOOKING_STATUS.ACTION_PENDING,
          toState: BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED,
          timestamp: pastDate(1),
          performedBy: admin1._id,
          performedByRole: USER_ROLES.ADMIN_1,
          reason: 'ID proof image is blurry. Please upload a clearer copy.',
        },
      ],
      currentAssignee: {
        adminId: admin1._id,
        role: USER_ROLES.ADMIN_1,
        assignedAt: pastDate(3),
      },
      pricing: {
        subtotal: 75000,
        taxPercentage: 18,
        taxAmount: 13500,
        totalAmount: 88500,
        paidAmount: 0,
        dueAmount: 88500,
      },
    },

    // ============================================
    // STAGE 2: For ADMIN2 - Availability & Payment
    // ============================================

    // Booking 4: DOC_APPROVED - Ready for Admin2 availability check
    {
      bookingNumber: generateBookingNumber(4),
      customerId: customer2._id,
      customerName: 'Rakesh Sharma',
      customerEmail: 'customer2@example.com',
      customerPhone: '+919876543215',
      organizationId,
      eventType: 'WEDDING',
      eventName: 'Sharma-Verma Wedding',
      eventDescription: 'Grand Indian wedding ceremony',
      specialRequests: 'Mandap setup, havan kund required',
      halls: [{
        hallId: hall2._id,
        hallName: hall2.name,
        date: futureDate(90),
        timeSlot: { startTime: '10:00', endTime: '22:00', name: 'Full Day' },
        guestCount: 400,
        basePrice: 200000,
        additionalCharges: [
          { description: 'Mandap Setup', amount: 50000 },
          { description: 'Havan Kund', amount: 10000 },
        ],
        discount: 15000,
        subtotal: 245000,
      }],
      documents: [
        {
          type: 'ID_PROOF',
          name: 'Voter ID',
          url: '/uploads/docs/voter_id.pdf',
          uploadedAt: pastDate(5),
          status: 'VERIFIED',
          verifiedAt: pastDate(2),
          verifiedBy: admin1._id,
        },
      ],
      status: BOOKING_STATUS.DOC_APPROVED,
      stateHistory: [
        {
          fromState: BOOKING_STATUS.ACTION_PENDING,
          toState: BOOKING_STATUS.DOC_APPROVED,
          timestamp: pastDate(2),
          performedBy: admin1._id,
          performedByRole: USER_ROLES.ADMIN_1,
          reason: 'All documents verified successfully',
        },
      ],
      admin1ApprovalAt: pastDate(2),
      admin1ApprovedBy: admin1._id,
      currentAssignee: {
        adminId: admin2._id,
        role: USER_ROLES.ADMIN_2,
        assignedAt: pastDate(2),
      },
      pricing: {
        subtotal: 245000,
        taxPercentage: 18,
        taxAmount: 44100,
        totalAmount: 289100,
        paidAmount: 0,
        dueAmount: 289100,
      },
    },

    // Booking 5: PAYMENT_REQUESTED - Admin2 requested advance payment
    {
      bookingNumber: generateBookingNumber(5),
      customerId: customer1._id,
      customerName: 'Amit Kumar',
      customerEmail: 'customer@example.com',
      customerPhone: '+919876543214',
      organizationId,
      eventType: 'RECEPTION',
      eventName: 'Kumar Engagement Ceremony',
      eventDescription: 'Traditional engagement ceremony',
      specialRequests: 'Traditional decorations',
      halls: [{
        hallId: hall3._id,
        hallName: hall3.name,
        date: futureDate(60),
        timeSlot: { startTime: '11:00', endTime: '16:00', name: 'Afternoon' },
        guestCount: 300,
        basePrice: 120000,
        additionalCharges: [{ description: 'Traditional Decor', amount: 35000 }],
        discount: 0,
        subtotal: 155000,
      }],
      documents: [
        {
          type: 'ID_PROOF',
          name: 'Aadhar Card',
          url: '/uploads/docs/aadhar_kumar.pdf',
          uploadedAt: pastDate(10),
          status: 'VERIFIED',
          verifiedAt: pastDate(7),
          verifiedBy: admin1._id,
        },
      ],
      status: BOOKING_STATUS.PAYMENT_REQUESTED,
      stateHistory: [
        {
          fromState: BOOKING_STATUS.ACTION_PENDING,
          toState: BOOKING_STATUS.DOC_APPROVED,
          timestamp: pastDate(7),
          performedBy: admin1._id,
          performedByRole: USER_ROLES.ADMIN_1,
          reason: 'Documents verified',
        },
        {
          fromState: BOOKING_STATUS.DOC_APPROVED,
          toState: BOOKING_STATUS.PAYMENT_REQUESTED,
          timestamp: pastDate(3),
          performedBy: admin2._id,
          performedByRole: USER_ROLES.ADMIN_2,
          reason: 'Hall available. Please pay 30% advance (₹54,870)',
        },
      ],
      admin1ApprovalAt: pastDate(7),
      admin1ApprovedBy: admin1._id,
      currentAssignee: {
        adminId: admin2._id,
        role: USER_ROLES.ADMIN_2,
        assignedAt: pastDate(7),
      },
      pricing: {
        subtotal: 155000,
        taxPercentage: 18,
        taxAmount: 27900,
        totalAmount: 182900,
        paidAmount: 0,
        dueAmount: 182900,
      },
    },

    // Booking 6: PAYMENT_PENDING - Customer initiated payment
    {
      bookingNumber: generateBookingNumber(6),
      customerId: customer1._id,
      customerName: 'Suresh Patel',
      customerEmail: 'customer@example.com',
      customerPhone: '+919876543214',
      organizationId,
      eventType: 'ANNIVERSARY',
      eventName: 'Golden Jubilee Anniversary',
      eventDescription: '50th wedding anniversary celebration',
      specialRequests: 'Photo slideshow arrangement',
      halls: [{
        hallId: hall1._id,
        hallName: hall1.name,
        date: futureDate(40),
        timeSlot: { startTime: '18:00', endTime: '22:00', name: 'Evening' },
        guestCount: 250,
        basePrice: 100000,
        additionalCharges: [{ description: 'AV Setup', amount: 20000 }],
        discount: 10000,
        subtotal: 110000,
      }],
      documents: [
        {
          type: 'ID_PROOF',
          name: 'PAN Card',
          url: '/uploads/docs/pan_patel.pdf',
          uploadedAt: pastDate(15),
          status: 'VERIFIED',
          verifiedAt: pastDate(12),
          verifiedBy: admin1._id,
        },
      ],
      status: BOOKING_STATUS.PAYMENT_PENDING,
      stateHistory: [
        {
          fromState: BOOKING_STATUS.ACTION_PENDING,
          toState: BOOKING_STATUS.DOC_APPROVED,
          timestamp: pastDate(12),
          performedBy: admin1._id,
          performedByRole: USER_ROLES.ADMIN_1,
          reason: 'Documents verified',
        },
        {
          fromState: BOOKING_STATUS.DOC_APPROVED,
          toState: BOOKING_STATUS.PAYMENT_REQUESTED,
          timestamp: pastDate(8),
          performedBy: admin2._id,
          performedByRole: USER_ROLES.ADMIN_2,
          reason: 'Hall available, payment requested',
        },
        {
          fromState: BOOKING_STATUS.PAYMENT_REQUESTED,
          toState: BOOKING_STATUS.PAYMENT_PENDING,
          timestamp: pastDate(2),
          performedBy: customer1._id,
          performedByRole: USER_ROLES.CUSTOMER,
          reason: 'Payment initiated - ₹38,808 advance',
        },
      ],
      admin1ApprovalAt: pastDate(12),
      admin1ApprovedBy: admin1._id,
      currentAssignee: {
        adminId: admin2._id,
        role: USER_ROLES.ADMIN_2,
        assignedAt: pastDate(12),
      },
      pricing: {
        subtotal: 110000,
        taxPercentage: 18,
        taxAmount: 19800,
        totalAmount: 129800,
        paidAmount: 38940, // 30% advance
        dueAmount: 90860,
      },
    },

    // Booking 7: PAYMENT_VERIFIED - Ready for Admin3 final approval
    {
      bookingNumber: generateBookingNumber(7),
      customerId: customer2._id,
      customerName: 'Dr. Priya Mehta',
      customerEmail: 'customer2@example.com',
      customerPhone: '+919876543215',
      organizationId,
      eventType: 'CONFERENCE',
      eventName: 'Medical Summit 2026',
      eventDescription: 'Annual medical professionals conference',
      specialRequests: 'Multiple breakout rooms needed',
      halls: [{
        hallId: hall3._id,
        hallName: hall3.name,
        date: futureDate(75),
        timeSlot: { startTime: '08:00', endTime: '18:00', name: 'Full Day' },
        guestCount: 350,
        basePrice: 175000,
        additionalCharges: [
          { description: 'Breakout Rooms', amount: 30000 },
          { description: 'Catering', amount: 45000 },
        ],
        discount: 0,
        subtotal: 250000,
      }],
      documents: [
        {
          type: 'ID_PROOF',
          name: 'Driving License',
          url: '/uploads/docs/dl_mehta.pdf',
          uploadedAt: pastDate(20),
          status: 'VERIFIED',
          verifiedAt: pastDate(17),
          verifiedBy: admin1._id,
        },
        {
          type: 'ORGANIZATION_PROOF',
          name: 'Medical Association Certificate',
          url: '/uploads/docs/med_assoc.pdf',
          uploadedAt: pastDate(20),
          status: 'VERIFIED',
          verifiedAt: pastDate(17),
          verifiedBy: admin1._id,
        },
      ],
      status: BOOKING_STATUS.PAYMENT_VERIFIED,
      stateHistory: [
        {
          fromState: BOOKING_STATUS.ACTION_PENDING,
          toState: BOOKING_STATUS.DOC_APPROVED,
          timestamp: pastDate(17),
          performedBy: admin1._id,
          performedByRole: USER_ROLES.ADMIN_1,
          reason: 'All documents verified',
        },
        {
          fromState: BOOKING_STATUS.DOC_APPROVED,
          toState: BOOKING_STATUS.PAYMENT_REQUESTED,
          timestamp: pastDate(14),
          performedBy: admin2._id,
          performedByRole: USER_ROLES.ADMIN_2,
          reason: 'Hall available, please pay advance',
        },
        {
          fromState: BOOKING_STATUS.PAYMENT_REQUESTED,
          toState: BOOKING_STATUS.PAYMENT_PENDING,
          timestamp: pastDate(10),
          performedBy: customer2._id,
          performedByRole: USER_ROLES.CUSTOMER,
          reason: 'Payment initiated',
        },
        {
          fromState: BOOKING_STATUS.PAYMENT_PENDING,
          toState: BOOKING_STATUS.PAYMENT_VERIFIED,
          timestamp: pastDate(2),
          performedBy: admin2._id,
          performedByRole: USER_ROLES.ADMIN_2,
          reason: 'Advance payment of ₹88,500 verified',
        },
      ],
      admin1ApprovalAt: pastDate(17),
      admin1ApprovedBy: admin1._id,
      admin2ApprovalAt: pastDate(2),
      admin2ApprovedBy: admin2._id,
      currentAssignee: {
        adminId: admin3._id,
        role: USER_ROLES.ADMIN_3,
        assignedAt: pastDate(2),
      },
      pricing: {
        subtotal: 250000,
        taxPercentage: 18,
        taxAmount: 45000,
        totalAmount: 295000,
        paidAmount: 88500, // 30% advance
        dueAmount: 206500,
      },
    },

    // ============================================
    // STAGE 3: Completed/Other States
    // ============================================

    // Booking 8: FINAL_APPROVED - Fully approved booking
    {
      bookingNumber: generateBookingNumber(8),
      customerId: customer1._id,
      customerName: 'Arnab Roy',
      customerEmail: 'customer@example.com',
      customerPhone: '+919876543214',
      organizationId,
      eventType: 'WEDDING',
      eventName: 'Roy Wedding Ceremony',
      eventDescription: 'Bengali wedding ceremony',
      specialRequests: 'Traditional Bengali setup',
      halls: [{
        hallId: hall2._id,
        hallName: hall2.name,
        date: futureDate(15),
        timeSlot: { startTime: '17:00', endTime: '23:00', name: 'Evening' },
        guestCount: 350,
        basePrice: 160000,
        additionalCharges: [{ description: 'Bengali Decor', amount: 40000 }],
        discount: 0,
        subtotal: 200000,
      }],
      documents: [
        {
          type: 'ID_PROOF',
          name: 'Aadhar Card',
          url: '/uploads/docs/aadhar_roy.pdf',
          uploadedAt: pastDate(30),
          status: 'VERIFIED',
          verifiedAt: pastDate(27),
          verifiedBy: admin1._id,
        },
      ],
      status: BOOKING_STATUS.FINAL_APPROVED,
      stateHistory: [
        {
          fromState: BOOKING_STATUS.ACTION_PENDING,
          toState: BOOKING_STATUS.DOC_APPROVED,
          timestamp: pastDate(27),
          performedBy: admin1._id,
          performedByRole: USER_ROLES.ADMIN_1,
        },
        {
          fromState: BOOKING_STATUS.DOC_APPROVED,
          toState: BOOKING_STATUS.PAYMENT_REQUESTED,
          timestamp: pastDate(25),
          performedBy: admin2._id,
          performedByRole: USER_ROLES.ADMIN_2,
        },
        {
          fromState: BOOKING_STATUS.PAYMENT_REQUESTED,
          toState: BOOKING_STATUS.PAYMENT_PENDING,
          timestamp: pastDate(22),
          performedBy: customer1._id,
          performedByRole: USER_ROLES.CUSTOMER,
        },
        {
          fromState: BOOKING_STATUS.PAYMENT_PENDING,
          toState: BOOKING_STATUS.PAYMENT_VERIFIED,
          timestamp: pastDate(18),
          performedBy: admin2._id,
          performedByRole: USER_ROLES.ADMIN_2,
        },
        {
          fromState: BOOKING_STATUS.PAYMENT_VERIFIED,
          toState: BOOKING_STATUS.FINAL_APPROVED,
          timestamp: pastDate(10),
          performedBy: admin3._id,
          performedByRole: USER_ROLES.ADMIN_3,
          reason: 'Booking approved and confirmed',
        },
      ],
      admin1ApprovalAt: pastDate(27),
      admin1ApprovedBy: admin1._id,
      admin2ApprovalAt: pastDate(18),
      admin2ApprovedBy: admin2._id,
      admin3ApprovalAt: pastDate(10),
      admin3ApprovedBy: admin3._id,
      finalApprovalAt: pastDate(10),
      pricing: {
        subtotal: 200000,
        taxPercentage: 18,
        taxAmount: 36000,
        totalAmount: 236000,
        paidAmount: 70800, // 30% advance
        dueAmount: 165200,
      },
    },

    // Booking 9: DOCUMENT_REJECTED - Rejected by Admin1
    {
      bookingNumber: generateBookingNumber(9),
      customerId: customer2._id,
      customerName: 'Unknown User',
      customerEmail: 'customer2@example.com',
      customerPhone: '+919876543215',
      organizationId,
      eventType: 'OTHER',
      eventName: 'Private Party',
      eventDescription: 'Private celebration',
      halls: [{
        hallId: hall1._id,
        hallName: hall1.name,
        date: futureDate(25),
        timeSlot: { startTime: '20:00', endTime: '02:00', name: 'Night' },
        guestCount: 100,
        basePrice: 50000,
        additionalCharges: [],
        discount: 0,
        subtotal: 50000,
      }],
      documents: [
        {
          type: 'ID_PROOF',
          name: 'Suspicious ID',
          url: '/uploads/docs/fake_id.pdf',
          uploadedAt: pastDate(5),
          status: 'REJECTED',
          rejectionReason: 'Document appears to be fraudulent',
          verifiedBy: admin1._id,
          verifiedAt: pastDate(3),
        },
      ],
      status: BOOKING_STATUS.DOCUMENT_REJECTED,
      stateHistory: [
        {
          fromState: BOOKING_STATUS.ACTION_PENDING,
          toState: BOOKING_STATUS.DOCUMENT_REJECTED,
          timestamp: pastDate(3),
          performedBy: admin1._id,
          performedByRole: USER_ROLES.ADMIN_1,
          reason: 'Documents appear to be fraudulent. Booking rejected.',
        },
      ],
      rejectedAt: pastDate(3),
      rejectedBy: admin1._id,
      rejectionReason: 'Documents appear to be fraudulent',
      pricing: {
        subtotal: 50000,
        taxPercentage: 18,
        taxAmount: 9000,
        totalAmount: 59000,
        paidAmount: 0,
        dueAmount: 59000,
      },
    },

    // Booking 10: FINAL_REJECTED - Rejected by Admin3
    {
      bookingNumber: generateBookingNumber(10),
      customerId: customer1._id,
      customerName: 'Problem Customer',
      customerEmail: 'customer@example.com',
      customerPhone: '+919876543214',
      organizationId,
      eventType: 'BIRTHDAY',
      eventName: 'Rejected Birthday Party',
      eventDescription: 'Birthday celebration - rejected due to policy violation',
      halls: [{
        hallId: hall3._id,
        hallName: hall3.name,
        date: futureDate(35),
        timeSlot: { startTime: '18:00', endTime: '22:00', name: 'Evening' },
        guestCount: 80,
        basePrice: 45000,
        additionalCharges: [],
        discount: 0,
        subtotal: 45000,
      }],
      documents: [
        {
          type: 'ID_PROOF',
          name: 'Aadhar Card',
          url: '/uploads/docs/aadhar_problem.pdf',
          uploadedAt: pastDate(25),
          status: 'VERIFIED',
          verifiedAt: pastDate(22),
          verifiedBy: admin1._id,
        },
      ],
      status: BOOKING_STATUS.FINAL_REJECTED,
      stateHistory: [
        {
          fromState: BOOKING_STATUS.ACTION_PENDING,
          toState: BOOKING_STATUS.DOC_APPROVED,
          timestamp: pastDate(22),
          performedBy: admin1._id,
          performedByRole: USER_ROLES.ADMIN_1,
        },
        {
          fromState: BOOKING_STATUS.DOC_APPROVED,
          toState: BOOKING_STATUS.PAYMENT_REQUESTED,
          timestamp: pastDate(20),
          performedBy: admin2._id,
          performedByRole: USER_ROLES.ADMIN_2,
        },
        {
          fromState: BOOKING_STATUS.PAYMENT_REQUESTED,
          toState: BOOKING_STATUS.PAYMENT_PENDING,
          timestamp: pastDate(18),
          performedBy: customer1._id,
          performedByRole: USER_ROLES.CUSTOMER,
        },
        {
          fromState: BOOKING_STATUS.PAYMENT_PENDING,
          toState: BOOKING_STATUS.PAYMENT_VERIFIED,
          timestamp: pastDate(15),
          performedBy: admin2._id,
          performedByRole: USER_ROLES.ADMIN_2,
        },
        {
          fromState: BOOKING_STATUS.PAYMENT_VERIFIED,
          toState: BOOKING_STATUS.FINAL_REJECTED,
          timestamp: pastDate(10),
          performedBy: admin3._id,
          performedByRole: USER_ROLES.ADMIN_3,
          reason: 'Event type violates venue policies. Full refund will be processed.',
        },
      ],
      admin1ApprovalAt: pastDate(22),
      admin1ApprovedBy: admin1._id,
      admin2ApprovalAt: pastDate(15),
      admin2ApprovedBy: admin2._id,
      rejectedAt: pastDate(10),
      rejectedBy: admin3._id,
      rejectionReason: 'Event type violates venue policies. Full refund will be processed.',
      pricing: {
        subtotal: 45000,
        taxPercentage: 18,
        taxAmount: 8100,
        totalAmount: 53100,
        paidAmount: 15930,
        dueAmount: 37170,
      },
    },
  ];
};

/**
 * Seed the database
 */
async function seed(): Promise<void> {
  try {
    logger.info('Connecting to database...');
    await mongoose.connect(MONGODB_URI);
    logger.info('Connected to database');

    // Clear existing data (be careful in production!)
    if (process.env.NODE_ENV !== 'production') {
      logger.info('Clearing existing data...');
      await User.deleteMany({});
      await BanquetHall.deleteMany({});
      await Booking.deleteMany({});
    }

    // Create organization ID (simplified - in real app would have Organization model)
    const organizationId = new mongoose.Types.ObjectId();

    // Seed users
    logger.info('Seeding users...');
    const createdUsers: mongoose.Document[] = [];
    for (const userData of users) {
      // Pass plain password - the User model's pre-save hook will hash it
      const user = new User({
        ...userData,
        organizationId: userData.role !== USER_ROLES.CUSTOMER ? organizationId : undefined,
      });
      await user.save();
      createdUsers.push(user);
      logger.info(`Created user: ${userData.email} (${userData.role})`);
    }

    // Seed halls
    logger.info('Seeding halls...');
    const hallsData = getHalls(organizationId);
    const createdHalls: mongoose.Document[] = [];
    for (const hallData of hallsData) {
      const hall = new BanquetHall(hallData);
      await hall.save();
      createdHalls.push(hall);
      logger.info(`Created hall: ${hallData.name}`);
    }

    // Seed bookings
    logger.info('Seeding bookings...');
    const bookingsData = getBookings(createdUsers, createdHalls, organizationId);
    for (const bookingData of bookingsData) {
      const booking = new Booking(bookingData);
      await booking.save();
      logger.info(`Created booking: ${bookingData.bookingNumber} - ${bookingData.eventName} (${bookingData.status})`);
    }

    logger.info('='.repeat(60));
    logger.info('SEED COMPLETED SUCCESSFULLY');
    logger.info('='.repeat(60));
    logger.info('\nTest Accounts:');
    logger.info('-'.repeat(60));
    users.forEach((u) => {
      logger.info(`${u.role}: ${u.email} / ${u.password}`);
    });
    logger.info('-'.repeat(60));
    
    logger.info('\nSample Bookings Created:');
    logger.info('-'.repeat(60));
    logger.info('For ADMIN1 (Document Verification):');
    logger.info('  - Booking 1: ACTION_PENDING - Singh Wedding (ready for review)');
    logger.info('  - Booking 2: ACTION_PENDING - TechCorp Conference (ready for review)');
    logger.info('  - Booking 3: DOCUMENT_CHANGE_REQUESTED - Birthday (needs resubmit)');
    logger.info('');
    logger.info('For ADMIN2 (Availability & Payment):');
    logger.info('  - Booking 4: DOC_APPROVED - Sharma Wedding (check availability)');
    logger.info('  - Booking 5: PAYMENT_REQUESTED - Kumar Engagement (awaiting payment)');
    logger.info('  - Booking 6: PAYMENT_PENDING - Anniversary (verify payment)');
    logger.info('');
    logger.info('For ADMIN3 (Final Approval):');
    logger.info('  - Booking 7: PAYMENT_VERIFIED - Medical Summit (final approval)');
    logger.info('');
    logger.info('Completed/Terminal States:');
    logger.info('  - Booking 8: FINAL_APPROVED - Roy Wedding (confirmed)');
    logger.info('  - Booking 9: DOCUMENT_REJECTED - Private Party (rejected by Admin1)');
    logger.info('  - Booking 10: FINAL_REJECTED - Birthday (rejected by Admin3)');
    logger.info('-'.repeat(60));

  } catch (error) {
    logger.error('Seed failed:', error);
    throw error;
  } finally {
    await mongoose.disconnect();
    logger.info('Disconnected from database');
  }
}

// Run seed
seed()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
