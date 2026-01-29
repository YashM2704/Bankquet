/**
 * =================================================================
 * BANKQUET - CENTRALIZED CONSTANTS
 * =================================================================
 * All magic strings, numbers, and configuration values are defined here.
 * This ensures consistency across the application and makes maintenance easier.
 * NO HARD-CODED VALUES SHOULD EXIST OUTSIDE THIS FILE.
 * =================================================================
 */

/**
 * User roles in the system hierarchy
 * Ordered by privilege level (lowest to highest)
 */
export const USER_ROLES = {
  CUSTOMER: 'CUSTOMER',
  ADMIN_1: 'ADMIN_1',      // Document verification
  ADMIN_2: 'ADMIN_2',      // Availability & payment verification
  ADMIN_3: 'ADMIN_3',      // Final approval + System administrator (top-level)
} as const;

export type UserRole = typeof USER_ROLES[keyof typeof USER_ROLES];

/**
 * Role hierarchy for permission inheritance
 * Higher index = more privileges
 */
export const ROLE_HIERARCHY: readonly UserRole[] = [
  USER_ROLES.CUSTOMER,
  USER_ROLES.ADMIN_1,
  USER_ROLES.ADMIN_2,
  USER_ROLES.ADMIN_3,
] as const;

/**
 * Role creation rules - which roles can create which other roles
 * Enforced at API and database level
 */
export const ROLE_CREATION_RULES: Record<UserRole, readonly UserRole[]> = {
  [USER_ROLES.CUSTOMER]: [], // Cannot create any roles
  [USER_ROLES.ADMIN_1]: [], // Cannot create any roles
  [USER_ROLES.ADMIN_2]: [USER_ROLES.ADMIN_1], // Can only create Admin1
  [USER_ROLES.ADMIN_3]: [USER_ROLES.ADMIN_1, USER_ROLES.ADMIN_2], // Admin3 can create Admin1, Admin2 (top-level admin)
} as const;

/**
 * Role-specific dashboard routes
 */
export const ROLE_DASHBOARD_ROUTES: Record<UserRole, string> = {
  [USER_ROLES.CUSTOMER]: '/customer',
  [USER_ROLES.ADMIN_1]: '/admin1',
  [USER_ROLES.ADMIN_2]: '/admin2',
  [USER_ROLES.ADMIN_3]: '/admin3',
} as const;

/**
 * Booking lifecycle states - STRICT STATE MACHINE
 * State transitions are immutable and logged
 */
export const BOOKING_STATUS = {
  // Initial state - awaiting document submission/verification
  ACTION_PENDING: 'ACTION_PENDING',
  
  // Admin1 requested document changes
  DOCUMENT_CHANGE_REQUESTED: 'DOCUMENT_CHANGE_REQUESTED',
  
  // Admin1 rejected documents permanently
  DOCUMENT_REJECTED: 'DOCUMENT_REJECTED',
  
  // Admin1 approved documents, forwarded to Admin2
  DOC_APPROVED: 'DOC_APPROVED',
  
  // Admin2 verified availability, requesting payment
  PAYMENT_REQUESTED: 'PAYMENT_REQUESTED',
  
  // Customer initiated payment, awaiting verification
  PAYMENT_PENDING: 'PAYMENT_PENDING',
  
  // Admin2 verified payment, forwarded to Admin3
  PAYMENT_VERIFIED: 'PAYMENT_VERIFIED',
  
  // Admin3 final approval - TERMINAL STATE (success)
  FINAL_APPROVED: 'FINAL_APPROVED',
  
  // Admin3 final rejection - TERMINAL STATE (failure)
  FINAL_REJECTED: 'FINAL_REJECTED',
} as const;

export type BookingStatus = typeof BOOKING_STATUS[keyof typeof BOOKING_STATUS];

/**
 * Valid state transitions for the booking state machine
 * Each state maps to an array of valid next states
 */
export const BOOKING_STATE_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  [BOOKING_STATUS.ACTION_PENDING]: [
    BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED,
    BOOKING_STATUS.DOCUMENT_REJECTED,
    BOOKING_STATUS.DOC_APPROVED,
  ],
  [BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED]: [
    BOOKING_STATUS.ACTION_PENDING,
    BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED, // Allow re-requesting changes
    BOOKING_STATUS.DOCUMENT_REJECTED,
    BOOKING_STATUS.DOC_APPROVED,
  ],
  [BOOKING_STATUS.DOCUMENT_REJECTED]: [], // Terminal state
  [BOOKING_STATUS.DOC_APPROVED]: [
    BOOKING_STATUS.PAYMENT_REQUESTED,
    BOOKING_STATUS.FINAL_REJECTED,
  ],
  [BOOKING_STATUS.PAYMENT_REQUESTED]: [
    BOOKING_STATUS.PAYMENT_PENDING,
    BOOKING_STATUS.FINAL_REJECTED,
  ],
  [BOOKING_STATUS.PAYMENT_PENDING]: [
    BOOKING_STATUS.PAYMENT_VERIFIED,
    BOOKING_STATUS.PAYMENT_REQUESTED, // Payment failed, retry
    BOOKING_STATUS.FINAL_REJECTED,
  ],
  [BOOKING_STATUS.PAYMENT_VERIFIED]: [
    BOOKING_STATUS.FINAL_APPROVED,
    BOOKING_STATUS.FINAL_REJECTED,
  ],
  [BOOKING_STATUS.FINAL_APPROVED]: [], // Terminal state
  [BOOKING_STATUS.FINAL_REJECTED]: [], // Terminal state
} as const;

/**
 * Role-based state visibility - which states each role can see/manage
 */
export const ROLE_VISIBLE_STATES: Record<UserRole, readonly BookingStatus[]> = {
  [USER_ROLES.CUSTOMER]: Object.values(BOOKING_STATUS), // Can see own bookings in any state
  [USER_ROLES.ADMIN_1]: [
    BOOKING_STATUS.ACTION_PENDING,
    BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED,
  ],
  [USER_ROLES.ADMIN_2]: [
    BOOKING_STATUS.DOC_APPROVED,
    BOOKING_STATUS.PAYMENT_REQUESTED,
    BOOKING_STATUS.PAYMENT_PENDING,
    BOOKING_STATUS.PAYMENT_VERIFIED,
  ],
  [USER_ROLES.ADMIN_3]: Object.values(BOOKING_STATUS), // Admin3 is top-level, can see all states
} as const;

/**
 * Role-based state transitions - which role can perform which transitions
 */
export const ROLE_STATE_TRANSITIONS: Record<UserRole, Record<BookingStatus, readonly BookingStatus[]>> = {
  [USER_ROLES.CUSTOMER]: {
    [BOOKING_STATUS.ACTION_PENDING]: [],
    [BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED]: [BOOKING_STATUS.ACTION_PENDING], // Resubmit
    [BOOKING_STATUS.DOCUMENT_REJECTED]: [],
    [BOOKING_STATUS.DOC_APPROVED]: [],
    [BOOKING_STATUS.PAYMENT_REQUESTED]: [BOOKING_STATUS.PAYMENT_PENDING], // Make payment
    [BOOKING_STATUS.PAYMENT_PENDING]: [],
    [BOOKING_STATUS.PAYMENT_VERIFIED]: [],
    [BOOKING_STATUS.FINAL_APPROVED]: [],
    [BOOKING_STATUS.FINAL_REJECTED]: [],
  },
  [USER_ROLES.ADMIN_1]: {
    [BOOKING_STATUS.ACTION_PENDING]: [
      BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED,
      BOOKING_STATUS.DOCUMENT_REJECTED,
      BOOKING_STATUS.DOC_APPROVED,
    ],
    [BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED]: [
      BOOKING_STATUS.DOC_APPROVED,
      BOOKING_STATUS.DOCUMENT_REJECTED,
    ],
    [BOOKING_STATUS.DOCUMENT_REJECTED]: [],
    [BOOKING_STATUS.DOC_APPROVED]: [],
    [BOOKING_STATUS.PAYMENT_REQUESTED]: [],
    [BOOKING_STATUS.PAYMENT_PENDING]: [],
    [BOOKING_STATUS.PAYMENT_VERIFIED]: [],
    [BOOKING_STATUS.FINAL_APPROVED]: [],
    [BOOKING_STATUS.FINAL_REJECTED]: [],
  },
  [USER_ROLES.ADMIN_2]: {
    [BOOKING_STATUS.ACTION_PENDING]: [],
    [BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED]: [],
    [BOOKING_STATUS.DOCUMENT_REJECTED]: [],
    [BOOKING_STATUS.DOC_APPROVED]: [
      BOOKING_STATUS.PAYMENT_REQUESTED,
      BOOKING_STATUS.FINAL_REJECTED,
    ],
    [BOOKING_STATUS.PAYMENT_REQUESTED]: [],
    [BOOKING_STATUS.PAYMENT_PENDING]: [
      BOOKING_STATUS.PAYMENT_VERIFIED,
      BOOKING_STATUS.PAYMENT_REQUESTED, // Retry payment
      BOOKING_STATUS.FINAL_REJECTED,
    ],
    [BOOKING_STATUS.PAYMENT_VERIFIED]: [BOOKING_STATUS.FINAL_REJECTED], // Forward is automatic
    [BOOKING_STATUS.FINAL_APPROVED]: [],
    [BOOKING_STATUS.FINAL_REJECTED]: [],
  },
  [USER_ROLES.ADMIN_3]: {
    [BOOKING_STATUS.ACTION_PENDING]: [],
    [BOOKING_STATUS.DOCUMENT_CHANGE_REQUESTED]: [],
    [BOOKING_STATUS.DOCUMENT_REJECTED]: [],
    [BOOKING_STATUS.DOC_APPROVED]: [],
    [BOOKING_STATUS.PAYMENT_REQUESTED]: [],
    [BOOKING_STATUS.PAYMENT_PENDING]: [],
    [BOOKING_STATUS.PAYMENT_VERIFIED]: [
      BOOKING_STATUS.FINAL_APPROVED,
      BOOKING_STATUS.FINAL_REJECTED,
    ],
    [BOOKING_STATUS.FINAL_APPROVED]: [],
    [BOOKING_STATUS.FINAL_REJECTED]: [],
  },
} as const;

/**
 * Permissions mapped to each role for RBAC
 */
export const PERMISSIONS = {
  // Customer permissions
  VIEW_HALLS: 'view:halls',
  CREATE_BOOKING: 'create:booking',
  VIEW_OWN_BOOKINGS: 'view:own_bookings',
  EDIT_OWN_BOOKING: 'edit:own_booking',
  CANCEL_OWN_BOOKING: 'cancel:own_booking',
  MAKE_PAYMENT: 'make:payment',
  DOWNLOAD_INVOICE: 'download:invoice',
  
  // Admin1 permissions
  VIEW_PENDING_BOOKINGS: 'view:pending_bookings',
  VERIFY_DOCUMENTS: 'verify:documents',
  REQUEST_DOCUMENT_CHANGES: 'request:document_changes',
  REJECT_DOCUMENTS: 'reject:documents',
  APPROVE_DOCUMENTS: 'approve:documents',
  
  // Admin2 permissions
  CHECK_AVAILABILITY: 'check:availability',
  RESOLVE_CONFLICTS: 'resolve:conflicts',
  REQUEST_PAYMENT: 'request:payment',
  VERIFY_PAYMENT: 'verify:payment',
  
  // Admin3 permissions (includes super admin capabilities)
  VIEW_FULL_LIFECYCLE: 'view:full_lifecycle',
  FINAL_APPROVE: 'final:approve',
  FINAL_REJECT: 'final:reject',
  CREATE_ADMIN_1: 'create:admin_1',
  CREATE_ADMIN_2: 'create:admin_2',
  MANAGE_ADMINS: 'manage:admins',
  MANAGE_HALLS: 'manage:halls',
  VIEW_AUDIT_LOGS: 'view:audit_logs',
  SYSTEM_OVERRIDE: 'system:override',
  MANAGE_SETTINGS: 'manage:settings',
  VIEW_ANALYTICS: 'view:analytics',
} as const;

export type Permission = typeof PERMISSIONS[keyof typeof PERMISSIONS];

/**
 * Role-Permission mapping for RBAC
 */
export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  [USER_ROLES.CUSTOMER]: [
    PERMISSIONS.VIEW_HALLS,
    PERMISSIONS.CREATE_BOOKING,
    PERMISSIONS.VIEW_OWN_BOOKINGS,
    PERMISSIONS.EDIT_OWN_BOOKING,
    PERMISSIONS.CANCEL_OWN_BOOKING,
    PERMISSIONS.MAKE_PAYMENT,
    PERMISSIONS.DOWNLOAD_INVOICE,
  ],
  [USER_ROLES.ADMIN_1]: [
    PERMISSIONS.VIEW_HALLS,
    PERMISSIONS.VIEW_PENDING_BOOKINGS,
    PERMISSIONS.VERIFY_DOCUMENTS,
    PERMISSIONS.REQUEST_DOCUMENT_CHANGES,
    PERMISSIONS.REJECT_DOCUMENTS,
    PERMISSIONS.APPROVE_DOCUMENTS,
  ],
  [USER_ROLES.ADMIN_2]: [
    PERMISSIONS.VIEW_HALLS,
    PERMISSIONS.VIEW_PENDING_BOOKINGS,
    PERMISSIONS.CHECK_AVAILABILITY,
    PERMISSIONS.RESOLVE_CONFLICTS,
    PERMISSIONS.REQUEST_PAYMENT,
    PERMISSIONS.VERIFY_PAYMENT,
    PERMISSIONS.CREATE_ADMIN_1, // Admin2 can create Admin1
  ],
  [USER_ROLES.ADMIN_3]: [
    // Admin3 has ALL permissions (top-level admin)
    ...Object.values(PERMISSIONS),
  ],
} as const;

/**
 * Payment status states
 */
export const PAYMENT_STATUS = {
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  REFUNDED: 'REFUNDED',
  PARTIALLY_REFUNDED: 'PARTIALLY_REFUNDED',
} as const;

export type PaymentStatus = typeof PAYMENT_STATUS[keyof typeof PAYMENT_STATUS];

/**
 * Payment gateway types
 */
export const PAYMENT_GATEWAY = {
  MOCK: 'MOCK',
  STRIPE: 'STRIPE',
  RAZORPAY: 'RAZORPAY',
} as const;

export type PaymentGateway = typeof PAYMENT_GATEWAY[keyof typeof PAYMENT_GATEWAY];

/**
 * Audit log action types
 */
export const AUDIT_ACTIONS = {
  // User actions
  USER_REGISTERED: 'USER_REGISTERED',
  USER_LOGIN: 'USER_LOGIN',
  USER_LOGOUT: 'USER_LOGOUT',
  USER_PASSWORD_CHANGED: 'USER_PASSWORD_CHANGED',
  USER_PROFILE_UPDATED: 'USER_PROFILE_UPDATED',
  
  // Booking actions
  BOOKING_CREATED: 'BOOKING_CREATED',
  BOOKING_UPDATED: 'BOOKING_UPDATED',
  BOOKING_CANCELLED: 'BOOKING_CANCELLED',
  BOOKING_STATUS_CHANGED: 'BOOKING_STATUS_CHANGED',
  BOOKING_DOCUMENTS_UPLOADED: 'BOOKING_DOCUMENTS_UPLOADED',
  
  // Admin actions
  ADMIN_CREATED: 'ADMIN_CREATED',
  ADMIN_ROLE_CHANGED: 'ADMIN_ROLE_CHANGED',
  ADMIN_DEACTIVATED: 'ADMIN_DEACTIVATED',
  DOCUMENT_VERIFIED: 'DOCUMENT_VERIFIED',
  DOCUMENT_REJECTED: 'DOCUMENT_REJECTED',
  DOCUMENT_CHANGE_REQUESTED: 'DOCUMENT_CHANGE_REQUESTED',
  AVAILABILITY_CHECKED: 'AVAILABILITY_CHECKED',
  PAYMENT_REQUESTED: 'PAYMENT_REQUESTED',
  PAYMENT_VERIFIED: 'PAYMENT_VERIFIED',
  BOOKING_FINAL_APPROVED: 'BOOKING_FINAL_APPROVED',
  BOOKING_FINAL_REJECTED: 'BOOKING_FINAL_REJECTED',
  
  // Payment actions
  PAYMENT_INITIATED: 'PAYMENT_INITIATED',
  PAYMENT_COMPLETED: 'PAYMENT_COMPLETED',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  REFUND_INITIATED: 'REFUND_INITIATED',
  REFUND_COMPLETED: 'REFUND_COMPLETED',
  
  // System actions
  SYSTEM_OVERRIDE: 'SYSTEM_OVERRIDE',
  SETTINGS_UPDATED: 'SETTINGS_UPDATED',
} as const;

export type AuditAction = typeof AUDIT_ACTIONS[keyof typeof AUDIT_ACTIONS];

/**
 * Notification types
 */
export const NOTIFICATION_TYPES = {
  BOOKING_CREATED: 'BOOKING_CREATED',
  BOOKING_STATUS_UPDATED: 'BOOKING_STATUS_UPDATED',
  BOOKING_STATUS_UPDATE: 'BOOKING_STATUS_UPDATE', // Alias for consistency
  DOCUMENT_CHANGE_REQUIRED: 'DOCUMENT_CHANGE_REQUIRED',
  PAYMENT_REQUIRED: 'PAYMENT_REQUIRED',
  PAYMENT_RECEIVED: 'PAYMENT_RECEIVED',
  PAYMENT_REMINDER: 'PAYMENT_REMINDER',
  BOOKING_APPROVED: 'BOOKING_APPROVED',
  BOOKING_REJECTED: 'BOOKING_REJECTED',
  ADMIN_TASK_ASSIGNED: 'ADMIN_TASK_ASSIGNED',
  ADMIN_ALERT: 'ADMIN_ALERT',
} as const;

export type NotificationType = typeof NOTIFICATION_TYPES[keyof typeof NOTIFICATION_TYPES];

/**
 * WebSocket event names
 */
export const SOCKET_EVENTS = {
  // Connection events
  CONNECTION: 'connection',
  DISCONNECT: 'disconnect',
  ERROR: 'error',
  
  // Room events
  JOIN_ROOM: 'join_room',
  LEAVE_ROOM: 'leave_room',
  
  // Booking events
  BOOKING_CREATED: 'booking:created',
  BOOKING_UPDATED: 'booking:updated',
  BOOKING_STATUS_CHANGED: 'booking:status_changed',
  BOOKING_CANCELLED: 'booking:cancelled',
  
  // Availability events
  HALL_AVAILABILITY_UPDATED: 'hall:availability_updated',
  HALL_LOCKED: 'hall:locked',
  HALL_UNLOCKED: 'hall:unlocked',
  
  // Payment events
  PAYMENT_STATUS_UPDATED: 'payment:status_updated',
  
  // Notification events
  NOTIFICATION_RECEIVED: 'notification:received',
  
  // Admin events
  ADMIN_TASK_ASSIGNED: 'admin:task_assigned',
  ADMIN_TASK_COMPLETED: 'admin:task_completed',
} as const;

export type SocketEvent = typeof SOCKET_EVENTS[keyof typeof SOCKET_EVENTS];

/**
 * HTTP Status codes for consistent API responses
 */
export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

/**
 * Error codes for consistent error handling
 */
export const ERROR_CODES = {
  // Authentication errors
  INVALID_CREDENTIALS: 'AUTH_001',
  TOKEN_EXPIRED: 'AUTH_002',
  TOKEN_INVALID: 'AUTH_003',
  REFRESH_TOKEN_EXPIRED: 'AUTH_004',
  UNAUTHORIZED: 'AUTH_005',
  
  // Authorization errors
  FORBIDDEN: 'AUTHZ_001',
  INSUFFICIENT_PERMISSIONS: 'AUTHZ_002',
  ROLE_NOT_ALLOWED: 'AUTHZ_003',
  
  // Validation errors
  VALIDATION_FAILED: 'VAL_001',
  INVALID_INPUT: 'VAL_002',
  MISSING_REQUIRED_FIELD: 'VAL_003',
  
  // Resource errors
  RESOURCE_NOT_FOUND: 'RES_001',
  RESOURCE_ALREADY_EXISTS: 'RES_002',
  RESOURCE_CONFLICT: 'RES_003',
  
  // Booking errors
  BOOKING_NOT_FOUND: 'BOOK_001',
  INVALID_STATE_TRANSITION: 'BOOK_002',
  HALL_NOT_AVAILABLE: 'BOOK_003',
  BOOKING_CONFLICT: 'BOOK_004',
  BOOKING_LOCKED: 'BOOK_005',
  
  // Payment errors
  PAYMENT_FAILED: 'PAY_001',
  PAYMENT_NOT_FOUND: 'PAY_002',
  INVALID_PAYMENT_AMOUNT: 'PAY_003',
  REFUND_FAILED: 'PAY_004',
  
  // System errors
  INTERNAL_ERROR: 'SYS_001',
  DATABASE_ERROR: 'SYS_002',
  EXTERNAL_SERVICE_ERROR: 'SYS_003',
  RATE_LIMIT_EXCEEDED: 'SYS_004',
} as const;

export type ErrorCode = typeof ERROR_CODES[keyof typeof ERROR_CODES];

/**
 * Time constants (in milliseconds)
 */
export const TIME = {
  SECOND: 1000,
  MINUTE: 60 * 1000,
  HOUR: 60 * 60 * 1000,
  DAY: 24 * 60 * 60 * 1000,
  WEEK: 7 * 24 * 60 * 60 * 1000,
} as const;

/**
 * Pagination defaults
 */
export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  MAX_LIMIT: 100,
} as const;

/**
 * Availability lock duration (in milliseconds)
 * How long a hall slot is reserved during booking process
 */
export const AVAILABILITY_LOCK_DURATION = 15 * TIME.MINUTE;

/**
 * Token blacklist prefixes for Redis
 */
export const REDIS_KEYS = {
  ACCESS_TOKEN_BLACKLIST: 'bl:access:',
  REFRESH_TOKEN: 'rt:',
  RATE_LIMIT: 'rl:',
  AVAILABILITY_LOCK: 'lock:hall:',
  SESSION: 'session:',
} as const;

/**
 * Amenity types for banquet halls
 */
export const AMENITY_TYPES = {
  AC: 'AC',
  PARKING: 'PARKING',
  STAGE: 'STAGE',
  CATERING: 'CATERING',
  DECORATION: 'DECORATION',
  SOUND_SYSTEM: 'SOUND_SYSTEM',
  PROJECTOR: 'PROJECTOR',
  WIFI: 'WIFI',
  VALET: 'VALET',
  BRIDAL_ROOM: 'BRIDAL_ROOM',
  GREEN_ROOM: 'GREEN_ROOM',
  OUTDOOR_SPACE: 'OUTDOOR_SPACE',
} as const;

export type AmenityType = typeof AMENITY_TYPES[keyof typeof AMENITY_TYPES];

/**
 * Hall types - based on primary usage
 */
export const HALL_TYPES = {
  CONFERENCE: 'CONFERENCE',
  BANQUET: 'BANQUET',
  WEDDING: 'WEDDING',
  PARTY: 'PARTY',
  CORPORATE: 'CORPORATE',
  MULTI_PURPOSE: 'MULTI_PURPOSE',
} as const;

export type HallType = typeof HALL_TYPES[keyof typeof HALL_TYPES];

/**
 * Setup Styles - Different seating/table arrangements
 * Based on industry-standard banquet configurations
 */
export const SETUP_STYLES = {
  WEDDING: 'WEDDING',           // Round tables scattered, family tables near stage
  BOARD_MEETING: 'BOARD_MEETING', // Long rectangular table with chairs around
  HERRINGBONE: 'HERRINGBONE',   // Chairs slanting to stage for performance visibility
  HOLLOW_SQUARE: 'HOLLOW_SQUARE', // Tables joined in square with hollow center
  LECTURE_TRAINING: 'LECTURE_TRAINING', // Two sections with gap, maximum seating
  SCHOOLROOM: 'SCHOOLROOM',     // Like lecture but with tables in front of rows
  U_STYLE: 'U_STYLE',           // Three tables in U shape, chairs on one side
  THEATER: 'THEATER',           // Rows of chairs facing stage
  COCKTAIL: 'COCKTAIL',         // High tables, standing room
  BANQUET_ROUNDS: 'BANQUET_ROUNDS', // Traditional round table seating
} as const;

export type SetupStyle = typeof SETUP_STYLES[keyof typeof SETUP_STYLES];

/**
 * Service Types - Food service arrangements
 */
export const SERVICE_TYPES = {
  BUFFET: 'BUFFET',       // Self-service buffet line
  RECEPTION: 'RECEPTION', // Light snacks and cocktails
  PLATED: 'PLATED',       // Full table service
  FAMILY_STYLE: 'FAMILY_STYLE', // Shared platters at table
  STATIONS: 'STATIONS',   // Multiple food stations
} as const;

export type ServiceType = typeof SERVICE_TYPES[keyof typeof SERVICE_TYPES];

/**
 * Event types for event-driven architecture
 */
export const DOMAIN_EVENTS = {
  // User domain
  USER_CREATED: 'user.created',
  USER_UPDATED: 'user.updated',
  USER_DELETED: 'user.deleted',
  
  // Booking domain
  BOOKING_SUBMITTED: 'booking.submitted',
  BOOKING_DOCUMENTS_VERIFIED: 'booking.documents_verified',
  BOOKING_PAYMENT_REQUESTED: 'booking.payment_requested',
  BOOKING_PAYMENT_RECEIVED: 'booking.payment_received',
  BOOKING_APPROVED: 'booking.approved',
  BOOKING_REJECTED: 'booking.rejected',
  BOOKING_CANCELLED: 'booking.cancelled',
  
  // Payment domain
  PAYMENT_INITIATED: 'payment.initiated',
  PAYMENT_COMPLETED: 'payment.completed',
  PAYMENT_FAILED: 'payment.failed',
  PAYMENT_REFUNDED: 'payment.refunded',
  
  // Hall domain
  HALL_CREATED: 'hall.created',
  HALL_UPDATED: 'hall.updated',
  HALL_AVAILABILITY_CHANGED: 'hall.availability_changed',
} as const;

export type DomainEvent = typeof DOMAIN_EVENTS[keyof typeof DOMAIN_EVENTS];
