/**
 * =================================================================
 * BANKQUET - USER MODEL
 * =================================================================
 * Enterprise-grade user schema with role-based access control.
 * Supports password hashing, refresh token management, and audit.
 * =================================================================
 */

import mongoose, { Document, Model, Schema } from 'mongoose';
import bcrypt from 'bcryptjs';
import { 
  USER_ROLES, 
  UserRole 
} from '../constants/index.js';
import { config } from '../config/index.js';
import { 
  baseSchemaOptions, 
  addSoftDelete, 
  addCommonIndexes 
} from './base.schema.js';

/**
 * User document interface
 */
export interface IUser extends Document {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: UserRole;
  avatar?: string;
  isActive: boolean;
  isEmailVerified: boolean;
  emailVerificationToken?: string;
  emailVerificationExpires?: Date;
  passwordResetToken?: string;
  passwordResetExpires?: Date;
  lastLogin?: Date;
  loginAttempts: number;
  lockUntil?: Date;
  refreshTokens: Array<{
    token: string;
    expiresAt: Date;
    userAgent?: string;
    ip?: string;
  }>;
  // Address for customers
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
  };
  // Organization for multi-tenant support
  organizationId?: mongoose.Types.ObjectId;
  // Timestamps
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
  deletedAt?: Date;
  
  // Instance methods
  comparePassword(candidatePassword: string): Promise<boolean>;
  isLocked(): boolean;
  incrementLoginAttempts(): Promise<void>;
  resetLoginAttempts(): Promise<void>;
  addRefreshToken(token: string, expiresAt: Date, userAgent?: string, ip?: string): Promise<void>;
  removeRefreshToken(token: string): Promise<void>;
  clearAllRefreshTokens(): Promise<void>;
  getFullName(): string;
}

/**
 * User model static methods interface
 */
export interface IUserModel extends Model<IUser> {
  findByEmail(email: string): Promise<IUser | null>;
  findActiveById(id: string): Promise<IUser | null>;
}

/**
 * User Schema Definition
 */
const userSchema = new Schema<IUser, IUserModel>(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[\w-]+(\.[\w-]+)*@([\w-]+\.)+[a-zA-Z]{2,7}$/,
        'Please provide a valid email address',
      ],
      index: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false, // Never return password by default
    },
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
      maxlength: [50, 'First name cannot exceed 50 characters'],
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true,
      maxlength: [50, 'Last name cannot exceed 50 characters'],
    },
    phone: {
      type: String,
      trim: true,
      match: [/^\+?[\d\s-]{10,}$/, 'Please provide a valid phone number'],
    },
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      default: USER_ROLES.CUSTOMER,
      index: true,
    },
    avatar: {
      type: String,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationToken: {
      type: String,
      select: false,
    },
    emailVerificationExpires: {
      type: Date,
      select: false,
    },
    passwordResetToken: {
      type: String,
      select: false,
    },
    passwordResetExpires: {
      type: Date,
      select: false,
    },
    lastLogin: {
      type: Date,
      default: null,
    },
    loginAttempts: {
      type: Number,
      default: 0,
    },
    lockUntil: {
      type: Date,
      default: null,
    },
    refreshTokens: [
      {
        token: { type: String, required: true },
        expiresAt: { type: Date, required: true },
        userAgent: { type: String },
        ip: { type: String },
      },
    ],
    address: {
      street: { type: String },
      city: { type: String },
      state: { type: String },
      zipCode: { type: String },
      country: { type: String },
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      index: true,
    },
  },
  baseSchemaOptions
);

// Apply common schema enhancements
addSoftDelete(userSchema);
addCommonIndexes(userSchema);

// Compound indexes for common queries
userSchema.index({ email: 1, isActive: 1 });
userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ organizationId: 1, role: 1 });

// Virtual for full name
userSchema.virtual('fullName').get(function (this: IUser) {
  return `${this.firstName} ${this.lastName}`;
});

/**
 * Pre-save hook to hash password
 * Only hashes if password was modified
 */
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }

  try {
    const salt = await bcrypt.genSalt(config.security.bcryptSaltRounds);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error as Error);
  }
});

/**
 * Pre-save hook to clean expired refresh tokens
 */
userSchema.pre('save', function (next) {
  if (this.refreshTokens && this.refreshTokens.length > 0) {
    this.refreshTokens = this.refreshTokens.filter(
      (rt) => rt.expiresAt > new Date()
    );
  }
  next();
});

/**
 * Compare password method
 * Compares candidate password with hashed password
 */
userSchema.methods['comparePassword'] = async function (
  candidatePassword: string
): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

/**
 * Check if account is locked
 */
userSchema.methods['isLocked'] = function (): boolean {
  return this.lockUntil !== null && this.lockUntil > new Date();
};

/**
 * Increment login attempts and lock if necessary
 */
userSchema.methods['incrementLoginAttempts'] = async function (): Promise<void> {
  const MAX_LOGIN_ATTEMPTS = 5;
  const LOCK_TIME = 30 * 60 * 1000; // 30 minutes

  // If previous lock has expired, reset attempts
  if (this.lockUntil && this.lockUntil < new Date()) {
    await this.updateOne({
      $set: { loginAttempts: 1 },
      $unset: { lockUntil: 1 },
    });
    return;
  }

  // Increment attempts
  const updates: Record<string, unknown> = { $inc: { loginAttempts: 1 } };

  // Lock account if max attempts reached
  if (this.loginAttempts + 1 >= MAX_LOGIN_ATTEMPTS && !this.isLocked()) {
    updates['$set'] = { lockUntil: new Date(Date.now() + LOCK_TIME) };
  }

  await this.updateOne(updates);
};

/**
 * Reset login attempts after successful login
 */
userSchema.methods['resetLoginAttempts'] = async function (): Promise<void> {
  await this.updateOne({
    $set: { loginAttempts: 0, lastLogin: new Date() },
    $unset: { lockUntil: 1 },
  });
};

/**
 * Add refresh token to user's token list
 */
userSchema.methods['addRefreshToken'] = async function (
  token: string,
  expiresAt: Date,
  userAgent?: string,
  ip?: string
): Promise<void> {
  // Limit stored refresh tokens (max 5 devices)
  const MAX_TOKENS = 5;
  if (this.refreshTokens.length >= MAX_TOKENS) {
    // Remove oldest token
    this.refreshTokens.shift();
  }

  this.refreshTokens.push({ token, expiresAt, userAgent, ip });
  await this.save();
};

/**
 * Remove a specific refresh token
 */
userSchema.methods['removeRefreshToken'] = async function (
  token: string
): Promise<void> {
  this.refreshTokens = this.refreshTokens.filter(
    (rt: { token: string }) => rt.token !== token
  );
  await this.save();
};

/**
 * Clear all refresh tokens (logout from all devices)
 */
userSchema.methods['clearAllRefreshTokens'] = async function (): Promise<void> {
  this.refreshTokens = [];
  await this.save();
};

/**
 * Get full name helper
 */
userSchema.methods['getFullName'] = function (): string {
  return `${this.firstName} ${this.lastName}`;
};

/**
 * Static method: Find user by email
 */
userSchema.statics['findByEmail'] = function (
  email: string
): Promise<IUser | null> {
  return this.findOne({ email: email.toLowerCase(), isActive: true });
};

/**
 * Static method: Find active user by ID
 */
userSchema.statics['findActiveById'] = function (
  id: string
): Promise<IUser | null> {
  return this.findOne({ _id: id, isActive: true });
};

export const User = mongoose.model<IUser, IUserModel>('User', userSchema);
export default User;
