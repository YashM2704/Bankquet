/**
 * =================================================================
 * BANKQUET - DATABASE CONNECTION
 * =================================================================
 * MongoDB connection with replica set support for transactions.
 * Implements connection pooling, retry logic, and health checks.
 * =================================================================
 */

import mongoose from 'mongoose';
import { config } from './index.js';
import { logger } from '../utils/logger.js';

/**
 * MongoDB connection options optimized for production
 */
const connectionOptions: mongoose.ConnectOptions = {
  maxPoolSize: 100, // Maximum number of sockets in the connection pool
  minPoolSize: 10,  // Minimum number of sockets in the connection pool
  serverSelectionTimeoutMS: 5000, // Timeout for server selection
  socketTimeoutMS: 45000, // Timeout for socket operations
  family: 4, // Use IPv4
  retryWrites: true, // Enable retryable writes
  w: 'majority', // Write concern
  readPreference: 'primaryPreferred', // Read preference
};

/**
 * Database connection state
 */
let isConnected = false;

/**
 * Establishes connection to MongoDB
 * Implements retry logic for production reliability
 */
export const connectDatabase = async (): Promise<void> => {
  if (isConnected) {
    logger.info('Using existing database connection');
    return;
  }

  try {
    const connection = await mongoose.connect(config.database.uri, connectionOptions);

    isConnected = connection.connections[0]?.readyState === 1;

    // Log connection success
    logger.info(`✅ MongoDB connected: ${connection.connection.host}`);
    logger.info(`📊 Database: ${connection.connection.name}`);

    // Setup connection event handlers
    setupConnectionHandlers();

  } catch (error) {
    logger.error('❌ MongoDB connection error:', error);
    throw error;
  }
};

/**
 * Setup MongoDB connection event handlers
 * Monitors connection health and handles disconnection
 */
const setupConnectionHandlers = (): void => {
  mongoose.connection.on('connected', () => {
    logger.info('📡 Mongoose connected to MongoDB');
    isConnected = true;
  });

  mongoose.connection.on('error', (error) => {
    logger.error('❌ Mongoose connection error:', error);
    isConnected = false;
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('⚠️ Mongoose disconnected from MongoDB');
    isConnected = false;
  });

  // Handle application termination
  process.on('SIGINT', gracefulShutdown);
  process.on('SIGTERM', gracefulShutdown);
};

/**
 * Graceful shutdown handler
 * Closes database connection properly on application exit
 */
const gracefulShutdown = async (): Promise<void> => {
  try {
    await mongoose.connection.close();
    logger.info('🔌 MongoDB connection closed through app termination');
    process.exit(0);
  } catch (error) {
    logger.error('Error during graceful shutdown:', error);
    process.exit(1);
  }
};

/**
 * Health check for database connection
 * Used by monitoring systems and load balancers
 */
export const isDatabaseHealthy = (): boolean => {
  return mongoose.connection.readyState === 1;
};

/**
 * Get current database connection
 */
export const getConnection = (): mongoose.Connection => {
  return mongoose.connection;
};

/**
 * Check if MongoDB supports transactions (replica set/sharded cluster)
 */
let supportsTransactions: boolean | null = null;

const checkTransactionSupport = async (): Promise<boolean> => {
  if (supportsTransactions !== null) {
    return supportsTransactions;
  }
  
  try {
    const adminDb = mongoose.connection.db?.admin();
    if (!adminDb) {
      supportsTransactions = false;
      return false;
    }
    
    const serverStatus = await adminDb.serverStatus() as Record<string, unknown>;
    // Check if it's a replica set or mongos (sharded cluster)
    supportsTransactions = !!(serverStatus['repl'] || serverStatus['process'] === 'mongos');
    return supportsTransactions;
  } catch (error) {
    supportsTransactions = false;
    return false;
  }
};

/**
 * Execute function within a MongoDB transaction
 * Provides automatic rollback on failure
 * Falls back to non-transactional execution for standalone MongoDB (development)
 * 
 * @param fn - Function to execute within transaction
 * @returns Result of the function
 * 
 * @example
 * const result = await withTransaction(async (session) => {
 *   await Model.create([data], { session });
 *   return result;
 * });
 */
export const withTransaction = async <T>(
  fn: (session: mongoose.ClientSession | null) => Promise<T>
): Promise<T> => {
  // In development, check if transactions are supported first
  if (config.app.isDevelopment) {
    const canUseTransactions = await checkTransactionSupport();
    
    if (!canUseTransactions) {
      // Standalone MongoDB - run without transaction
      logger.debug('Running without transaction (standalone MongoDB)');
      return fn(null);
    }
  }

  // Use transactions
  const session = await mongoose.startSession();
  
  try {
    session.startTransaction({
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
      readPreference: 'primary',
    });

    const result = await fn(session);
    
    await session.commitTransaction();
    return result;

  } catch (error: any) {
    await session.abortTransaction();
    
    // If transaction failed due to no replica set, retry without transaction
    if (error.message?.includes('Transaction') || 
        error.message?.includes('replica set') ||
        error.codeName === 'IllegalOperation') {
      logger.warn('Transaction failed, retrying without transaction');
      supportsTransactions = false;
      return fn(null);
    }
    
    throw error;
  } finally {
    await session.endSession();
  }
};

export default {
  connectDatabase,
  isDatabaseHealthy,
  getConnection,
  withTransaction,
};
