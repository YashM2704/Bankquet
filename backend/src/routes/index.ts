/**
 * =================================================================
 * BANKQUET - ROUTES INDEX
 * =================================================================
 * Centralized route registration and exports.
 * =================================================================
 */

import { Router } from 'express';
import authRoutes from './auth.routes.js';
import bookingRoutes from './booking.routes.js';
import adminRoutes from './admin.routes.js';
import hallRoutes from './hall.routes.js';
import paymentRoutes from './payment.routes.js';
import notificationRoutes from './notification.routes.js';

const router = Router();

// API Root - provides API info
router.get('/', (req, res) => {
  res.json({
    success: true,
    name: 'Bankquet API',
    version: '1.0.0',
    description: 'Enterprise-grade Banquet Hall Booking System',
    endpoints: {
      health: '/api/v1/health',
      auth: '/api/v1/auth',
      halls: '/api/v1/halls',
      bookings: '/api/v1/bookings',
      payments: '/api/v1/payments',
      notifications: '/api/v1/notifications',
      admin: '/api/v1/admin',
    },
    timestamp: new Date().toISOString(),
  });
});

// API Health check
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Bankquet API is healthy',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
  });
});

// Mount routes
router.use('/auth', authRoutes);
router.use('/bookings', bookingRoutes);
router.use('/admin', adminRoutes);
router.use('/halls', hallRoutes);
router.use('/payments', paymentRoutes);
router.use('/notifications', notificationRoutes);

export default router;
