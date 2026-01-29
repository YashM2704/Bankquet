/**
 * =================================================================
 * BANKQUET - CENTRALIZED LOGGER
 * =================================================================
 * Production-grade logging with Winston.
 * Features: Log rotation, multiple transports, structured logging.
 * =================================================================
 */

import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import path from 'path';
import { config } from '../config/index.js';

/**
 * Custom log format with timestamp, level, and metadata
 */
const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.metadata({ fillExcept: ['message', 'level', 'timestamp'] }),
  winston.format.printf(({ timestamp, level, message, metadata }) => {
    const metaStr = Object.keys(metadata).length ? ` ${JSON.stringify(metadata)}` : '';
    return `[${timestamp}] ${level.toUpperCase()}: ${message}${metaStr}`;
  })
);

/**
 * Console format with colors for development
 */
const consoleFormat = winston.format.combine(
  winston.format.colorize({ all: true }),
  winston.format.timestamp({ format: 'HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const metaStr = Object.keys(meta).length > 1 ? ` ${JSON.stringify(meta.metadata || {})}` : '';
    return `[${timestamp}] ${level}: ${message}${metaStr}`;
  })
);

/**
 * Log directory path
 */
const logDir = path.resolve(process.cwd(), config.logging.dir);

/**
 * Daily rotate file transport for all logs
 */
const fileRotateTransport = new DailyRotateFile({
  dirname: logDir,
  filename: 'bankquet-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  maxSize: config.logging.maxSize,
  maxFiles: config.logging.maxFiles,
  format: logFormat,
  level: config.logging.level,
});

/**
 * Error-specific log file with longer retention
 */
const errorFileRotateTransport = new DailyRotateFile({
  dirname: logDir,
  filename: 'error-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  maxSize: config.logging.maxSize,
  maxFiles: '30d', // Keep error logs longer
  format: logFormat,
  level: 'error',
});

/**
 * Audit log file for compliance
 */
const auditFileRotateTransport = new DailyRotateFile({
  dirname: path.join(logDir, 'audit'),
  filename: 'audit-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  maxSize: config.logging.maxSize,
  maxFiles: '90d', // Keep audit logs for 90 days
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  level: 'info',
});

/**
 * Main application logger
 */
export const logger = winston.createLogger({
  level: config.logging.level,
  defaultMeta: { service: config.app.name },
  transports: [
    fileRotateTransport,
    errorFileRotateTransport,
  ],
  exceptionHandlers: [
    new DailyRotateFile({
      dirname: logDir,
      filename: 'exceptions-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      maxFiles: '30d',
    }),
  ],
  rejectionHandlers: [
    new DailyRotateFile({
      dirname: logDir,
      filename: 'rejections-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      maxFiles: '30d',
    }),
  ],
});

// Add console transport for non-production environments
if (!config.app.isProduction) {
  logger.add(
    new winston.transports.Console({
      format: consoleFormat,
    })
  );
}

/**
 * Dedicated audit logger for compliance logging
 * Separate from application logs for security
 */
export const auditLogger = winston.createLogger({
  level: 'info',
  defaultMeta: { service: `${config.app.name}-audit` },
  transports: [auditFileRotateTransport],
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
});

/**
 * HTTP request logger middleware for Express
 */
export const httpLogger = winston.createLogger({
  level: 'http',
  defaultMeta: { service: `${config.app.name}-http` },
  transports: [
    new DailyRotateFile({
      dirname: path.join(logDir, 'http'),
      filename: 'http-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      maxSize: config.logging.maxSize,
      maxFiles: config.logging.maxFiles,
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
      ),
    }),
  ],
});

// Add console for development
if (!config.app.isProduction) {
  httpLogger.add(
    new winston.transports.Console({
      format: consoleFormat,
    })
  );
}

/**
 * Log audit event for compliance tracking
 * 
 * @param action - The audit action being logged
 * @param userId - The user performing the action
 * @param details - Additional details about the action
 */
export const logAuditEvent = (
  action: string,
  userId: string,
  details: Record<string, unknown>
): void => {
  auditLogger.info({
    action,
    userId,
    details,
    timestamp: new Date().toISOString(),
    ip: details['ip'] || 'unknown',
    userAgent: details['userAgent'] || 'unknown',
  });
};

export default logger;
