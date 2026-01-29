/**
 * =================================================================
 * BANKQUET - SOCKET.IO SETUP
 * =================================================================
 * Real-time communication layer for:
 * - Live booking status updates
 * - Instant notifications
 * - Admin dashboard real-time data
 * - Hall availability updates
 * =================================================================
 */

import { Server as HTTPServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { verifyAccessToken } from '../utils/jwt.js';
import { logger } from '../utils/logger.js';
import { SOCKET_EVENTS, USER_ROLES } from '../constants/index.js';
import { eventEmitter } from '../events/index.js';

/**
 * Extended socket with user info
 */
interface AuthenticatedSocket extends Socket {
  userId?: string;
  userRole?: string;
  organizationId?: string;
}

/**
 * Room naming conventions
 */
const getRooms = {
  user: (userId: string) => `user:${userId}`,
  booking: (bookingId: string) => `booking:${bookingId}`,
  organization: (orgId: string) => `org:${orgId}`,
  admin: (role: string) => `admin:${role}`,
  hall: (hallId: string) => `hall:${hallId}`,
};

/**
 * Initialize Socket.IO server
 */
export const initializeSocket = (httpServer: HTTPServer): SocketIOServer => {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000'],
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // Authentication middleware
  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = verifyAccessToken(token);
      socket.userId = decoded.userId;
      socket.userRole = decoded.role;
      socket.organizationId = decoded.organizationId;

      next();
    } catch (error) {
      logger.warn('Socket authentication failed', { error });
      next(new Error('Invalid token'));
    }
  });

  // Connection handler
  io.on('connection', (socket: AuthenticatedSocket) => {
    const userId = socket.userId!;
    const userRole = socket.userRole!;
    const organizationId = socket.organizationId;

    logger.info(`Socket connected: ${socket.id}`, { userId, userRole });

    // Join user's personal room
    socket.join(getRooms.user(userId));

    // Join organization room if applicable
    if (organizationId) {
      socket.join(getRooms.organization(organizationId));
    }

    // Join admin-specific rooms
    if ([USER_ROLES.ADMIN_1, USER_ROLES.ADMIN_2, USER_ROLES.ADMIN_3].includes(userRole as any)) {
      socket.join(getRooms.admin(userRole));
      
      // Admin 3 (top-level admin) joins all admin rooms
      if (userRole === USER_ROLES.ADMIN_3) {
        socket.join(getRooms.admin('ALL'));
      }
    }

    // Subscribe to a booking's updates
    socket.on(SOCKET_EVENTS.BOOKING_SUBSCRIBE, (bookingId: string) => {
      socket.join(getRooms.booking(bookingId));
      logger.debug(`User ${userId} subscribed to booking ${bookingId}`);
    });

    // Unsubscribe from a booking
    socket.on(SOCKET_EVENTS.BOOKING_UNSUBSCRIBE, (bookingId: string) => {
      socket.leave(getRooms.booking(bookingId));
      logger.debug(`User ${userId} unsubscribed from booking ${bookingId}`);
    });

    // Subscribe to hall availability
    socket.on('hall:subscribe', (hallId: string) => {
      socket.join(getRooms.hall(hallId));
    });

    socket.on('hall:unsubscribe', (hallId: string) => {
      socket.leave(getRooms.hall(hallId));
    });

    // Handle disconnection
    socket.on('disconnect', (reason) => {
      logger.info(`Socket disconnected: ${socket.id}`, { userId, reason });
    });

    // Error handler
    socket.on('error', (error) => {
      logger.error('Socket error', { socketId: socket.id, userId, error });
    });
  });

  // Register event listeners to broadcast updates
  registerEventBroadcasters(io);

  logger.info('Socket.IO server initialized');

  return io;
};

/**
 * Register domain event listeners for real-time broadcasts
 */
const registerEventBroadcasters = (io: SocketIOServer): void => {
  // Booking status changes
  eventEmitter.on('booking:status_changed', (payload) => {
    // Notify customer
    io.to(getRooms.user(payload.customerId))
      .emit(SOCKET_EVENTS.BOOKING_STATUS_UPDATE, payload);

    // Notify subscribers to this booking
    io.to(getRooms.booking(payload.bookingId))
      .emit(SOCKET_EVENTS.BOOKING_STATUS_UPDATE, payload);

    // Notify relevant admins based on status
    const adminRoom = getAdminRoomForStatus(payload.status);
    if (adminRoom) {
      io.to(adminRoom).emit(SOCKET_EVENTS.ADMIN_BOOKING_UPDATE, {
        type: 'status_changed',
        ...payload,
      });
    }
  });

  // New booking created
  eventEmitter.on('booking:created', (payload) => {
    // Notify Admin 1 for document verification
    io.to(getRooms.admin(USER_ROLES.ADMIN_1))
      .to(getRooms.admin(USER_ROLES.ADMIN_3))
      .emit(SOCKET_EVENTS.ADMIN_NEW_BOOKING, payload);
  });

  // Payment events
  eventEmitter.on('payment:completed', (payload) => {
    io.to(getRooms.user(payload.customerId))
      .emit(SOCKET_EVENTS.PAYMENT_UPDATE, {
        type: 'completed',
        ...payload,
      });

    // Notify Admin 2 for payment verification
    io.to(getRooms.admin(USER_ROLES.ADMIN_2))
      .to(getRooms.admin(USER_ROLES.ADMIN_3))
      .emit(SOCKET_EVENTS.ADMIN_PAYMENT_UPDATE, {
        type: 'completed',
        ...payload,
      });
  });

  eventEmitter.on('payment:failed', (payload) => {
    io.to(getRooms.user(payload.customerId))
      .emit(SOCKET_EVENTS.PAYMENT_UPDATE, {
        type: 'failed',
        ...payload,
      });
  });

  // Hall availability changes
  eventEmitter.on('hall:updated', (payload) => {
    io.to(getRooms.hall(payload.hallId))
      .emit(SOCKET_EVENTS.HALL_AVAILABILITY_UPDATE, payload);
  });

  // In-app notifications
  eventEmitter.on('notification:send', (payload) => {
    if (payload.channels.includes('IN_APP')) {
      io.to(getRooms.user(payload.recipientId))
        .emit(SOCKET_EVENTS.NOTIFICATION, {
          type: payload.type,
          title: payload.title,
          message: payload.message,
          data: payload.data,
          timestamp: new Date().toISOString(),
        });
    }
  });
};

/**
 * Get admin room based on booking status
 */
const getAdminRoomForStatus = (status: string): string | null => {
  const statusToAdminMap: Record<string, string> = {
    ACTION_PENDING: USER_ROLES.ADMIN_1,
    DOCUMENTS_VERIFIED: USER_ROLES.ADMIN_2,
    DOCUMENT_CHANGES_REQUESTED: USER_ROLES.ADMIN_1,
    DOCUMENTS_REJECTED: USER_ROLES.ADMIN_1,
    PAYMENT_REQUESTED: USER_ROLES.ADMIN_2,
    PAYMENT_PENDING: USER_ROLES.ADMIN_2,
    PAYMENT_VERIFIED: USER_ROLES.ADMIN_3,
    FINAL_APPROVED: USER_ROLES.ADMIN_3,
    FINAL_REJECTED: USER_ROLES.ADMIN_3,
  };

  const role = statusToAdminMap[status];
  return role ? getRooms.admin(role) : null;
};

/**
 * Export socket instance getter for use in other modules
 */
let socketIO: SocketIOServer | null = null;

export const getSocketIO = (): SocketIOServer | null => socketIO;

export const setSocketIO = (io: SocketIOServer): void => {
  socketIO = io;
};

export default initializeSocket;
