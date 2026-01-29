/**
 * =================================================================
 * BANKQUET - BASE SCHEMA
 * =================================================================
 * Provides common schema functionality for all models.
 * Includes timestamps, soft delete, and common indexes.
 * =================================================================
 */

import { Schema, SchemaOptions } from 'mongoose';

/**
 * Base schema options for all models
 */
export const baseSchemaOptions: SchemaOptions = {
  timestamps: true, // Adds createdAt and updatedAt
  toJSON: {
    virtuals: true,
    transform: (_doc, ret) => {
      ret.id = ret._id;
      delete ret._id;
      delete ret.__v;
      delete ret.password; // Never expose password
      return ret;
    },
  },
  toObject: {
    virtuals: true,
  },
};

/**
 * Common fields that exist on all documents
 */
export interface IBaseDocument {
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
  isDeleted: boolean;
}

/**
 * Adds soft delete functionality to a schema
 * Documents are marked as deleted instead of being removed
 */
export const addSoftDelete = (schema: Schema): void => {
  schema.add({
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  });

  // Pre-find hooks to exclude soft-deleted documents
  schema.pre('find', function () {
    this.where({ isDeleted: { $ne: true } });
  });

  schema.pre('findOne', function () {
    this.where({ isDeleted: { $ne: true } });
  });

  schema.pre('countDocuments', function () {
    this.where({ isDeleted: { $ne: true } });
  });

  // Method to soft delete a document
  schema.methods['softDelete'] = async function (deletedBy?: string) {
    this.isDeleted = true;
    this.deletedAt = new Date();
    if (deletedBy) {
      this.deletedBy = deletedBy;
    }
    await this.save();
  };

  // Method to restore a soft-deleted document
  schema.methods['restore'] = async function () {
    this.isDeleted = false;
    this.deletedAt = null;
    this.deletedBy = null;
    await this.save();
  };
};

/**
 * Adds audit fields to track who created/modified a document
 */
export const addAuditFields = (schema: Schema): void => {
  schema.add({
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  });
};

/**
 * Common indexes for frequently queried fields
 */
export const addCommonIndexes = (schema: Schema): void => {
  schema.index({ createdAt: -1 });
  schema.index({ updatedAt: -1 });
};

export default {
  baseSchemaOptions,
  addSoftDelete,
  addAuditFields,
  addCommonIndexes,
};
