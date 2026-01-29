/**
 * =================================================================
 * BANKQUET - INVOICE MODEL
 * =================================================================
 * Invoice schema for PDF generation and record keeping.
 * Supports GST, multiple line items, and digital signatures.
 * =================================================================
 */

import mongoose, { Document, Model, Schema } from 'mongoose';
import { 
  baseSchemaOptions, 
  addSoftDelete, 
  addCommonIndexes 
} from './base.schema.js';

/**
 * Invoice line item interface
 */
export interface IInvoiceLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  hallId?: mongoose.Types.ObjectId;
  hallName?: string;
  date?: Date;
}

/**
 * Tax breakdown interface
 */
export interface ITaxBreakdown {
  name: string; // e.g., "CGST", "SGST", "IGST"
  rate: number;
  amount: number;
}

/**
 * Invoice document interface
 */
export interface IInvoice extends Document {
  invoiceNumber: string;
  bookingId: mongoose.Types.ObjectId;
  bookingNumber: string;
  paymentId?: mongoose.Types.ObjectId;
  // Customer details (snapshot at invoice generation)
  customer: {
    id: mongoose.Types.ObjectId;
    name: string;
    email: string;
    phone: string;
    address?: {
      street?: string;
      city?: string;
      state?: string;
      zipCode?: string;
      country?: string;
    };
    gstNumber?: string;
  };
  // Seller details
  seller: {
    name: string;
    address: string;
    phone: string;
    email: string;
    gstNumber: string;
    panNumber?: string;
    logo?: string;
  };
  // Line items
  lineItems: IInvoiceLineItem[];
  // Pricing summary
  subtotal: number;
  discountTotal: number;
  taxBreakdown: ITaxBreakdown[];
  taxTotal: number;
  grandTotal: number;
  amountPaid: number;
  amountDue: number;
  // Dates
  invoiceDate: Date;
  dueDate?: Date;
  paidDate?: Date;
  // Status
  status: 'DRAFT' | 'ISSUED' | 'PAID' | 'CANCELLED' | 'REFUNDED';
  // PDF
  pdfUrl?: string;
  pdfGeneratedAt?: Date;
  // Notes
  notes?: string;
  terms?: string;
  // Multi-tenant
  organizationId: mongoose.Types.ObjectId;
  // Timestamps
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
}

/**
 * Invoice model static methods
 */
export interface IInvoiceModel extends Model<IInvoice> {
  generateInvoiceNumber(organizationId: string): Promise<string>;
  findByBooking(bookingId: string): Promise<IInvoice | null>;
}

/**
 * Line item subdocument schema
 */
const lineItemSchema = new Schema<IInvoiceLineItem>(
  {
    description: {
      type: String,
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    discount: {
      type: Number,
      default: 0,
      min: 0,
    },
    taxRate: {
      type: Number,
      required: true,
      min: 0,
    },
    taxAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    total: {
      type: Number,
      required: true,
      min: 0,
    },
    hallId: {
      type: Schema.Types.ObjectId,
      ref: 'BanquetHall',
    },
    hallName: String,
    date: Date,
  },
  { _id: false }
);

/**
 * Tax breakdown subdocument schema
 */
const taxBreakdownSchema = new Schema<ITaxBreakdown>(
  {
    name: {
      type: String,
      required: true,
    },
    rate: {
      type: Number,
      required: true,
      min: 0,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

/**
 * Invoice Schema
 */
const invoiceSchema = new Schema<IInvoice, IInvoiceModel>(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    bookingNumber: {
      type: String,
      required: true,
    },
    paymentId: {
      type: Schema.Types.ObjectId,
      ref: 'Payment',
    },
    customer: {
      id: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
      name: { type: String, required: true },
      email: { type: String, required: true },
      phone: { type: String, required: true },
      address: {
        street: String,
        city: String,
        state: String,
        zipCode: String,
        country: String,
      },
      gstNumber: String,
    },
    seller: {
      name: { type: String, required: true },
      address: { type: String, required: true },
      phone: { type: String, required: true },
      email: { type: String, required: true },
      gstNumber: { type: String, required: true },
      panNumber: String,
      logo: String,
    },
    lineItems: {
      type: [lineItemSchema],
      required: true,
      validate: {
        validator: (v: IInvoiceLineItem[]) => v.length > 0,
        message: 'Invoice must have at least one line item',
      },
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    discountTotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    taxBreakdown: [taxBreakdownSchema],
    taxTotal: {
      type: Number,
      required: true,
      min: 0,
    },
    grandTotal: {
      type: Number,
      required: true,
      min: 0,
    },
    amountPaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    amountDue: {
      type: Number,
      required: true,
      min: 0,
    },
    invoiceDate: {
      type: Date,
      default: Date.now,
    },
    dueDate: Date,
    paidDate: Date,
    status: {
      type: String,
      enum: ['DRAFT', 'ISSUED', 'PAID', 'CANCELLED', 'REFUNDED'],
      default: 'DRAFT',
      index: true,
    },
    pdfUrl: String,
    pdfGeneratedAt: Date,
    notes: String,
    terms: String,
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
addSoftDelete(invoiceSchema);
addCommonIndexes(invoiceSchema);

// Indexes
invoiceSchema.index({ bookingId: 1, status: 1 });
invoiceSchema.index({ 'customer.id': 1, invoiceDate: -1 });
invoiceSchema.index({ organizationId: 1, invoiceDate: -1 });

/**
 * Generate invoice number
 */
invoiceSchema.statics['generateInvoiceNumber'] = async function (
  organizationId: string
): Promise<string> {
  const date = new Date();
  const fiscalYear =
    date.getMonth() >= 3
      ? `${date.getFullYear()}-${date.getFullYear() + 1}`
      : `${date.getFullYear() - 1}-${date.getFullYear()}`;

  const startOfFiscalYear =
    date.getMonth() >= 3
      ? new Date(date.getFullYear(), 3, 1)
      : new Date(date.getFullYear() - 1, 3, 1);

  const count = await this.countDocuments({
    organizationId,
    createdAt: { $gte: startOfFiscalYear },
  });

  const sequence = (count + 1).toString().padStart(5, '0');
  return `INV/${fiscalYear.slice(-5)}/${sequence}`;
};

/**
 * Find invoice by booking
 */
invoiceSchema.statics['findByBooking'] = function (
  bookingId: string
): Promise<IInvoice | null> {
  return this.findOne({ bookingId }).sort({ createdAt: -1 });
};

export const Invoice = mongoose.model<IInvoice, IInvoiceModel>(
  'Invoice',
  invoiceSchema
);
export default Invoice;
