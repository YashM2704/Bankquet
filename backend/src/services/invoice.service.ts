/**
 * =================================================================
 * BANKQUET - INVOICE SERVICE
 * =================================================================
 * Invoice generation and management.
 * Handles invoice creation, PDF generation, and GST compliance.
 * =================================================================
 */

import mongoose from 'mongoose';
import { Invoice, IInvoice, Booking, BanquetHall, User } from '../models/index.js';
import { NotFoundError, BadRequestError } from '../utils/errors.js';
import { AUDIT_ACTIONS } from '../constants/index.js';
import { logger, logAuditEvent } from '../utils/logger.js';
import { eventEmitter } from '../events/index.js';

/**
 * Invoice line item
 */
export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  taxRate?: number;
  taxAmount?: number;
  discount?: number;
}

/**
 * Invoice creation input
 */
export interface CreateInvoiceInput {
  bookingId: string;
  customerId: string;
  organizationId: string;
  dueDate: Date;
  notes?: string;
  termsAndConditions?: string;
  createdBy: string;
}

/**
 * Invoice Service Class
 */
export class InvoiceService {
  /**
   * Generate invoice for a booking
   */
  async generateInvoice(input: CreateInvoiceInput): Promise<IInvoice> {
    const {
      bookingId,
      customerId,
      organizationId,
      dueDate,
      notes,
      termsAndConditions,
      createdBy,
    } = input;

    // Fetch booking with hall details
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      throw new NotFoundError('Booking');
    }

    // Check if invoice already exists
    const existingInvoice = await Invoice.findOne({ bookingId, isDeleted: false });
    if (existingInvoice) {
      return existingInvoice;
    }

    // Fetch customer details
    const customer = await User.findById(customerId);
    if (!customer) {
      throw new NotFoundError('Customer');
    }

    // Fetch hall details for line items
    const hallIds = booking.halls.map((h) => h.hallId);
    const halls = await BanquetHall.find({ _id: { $in: hallIds } });
    const hallMap = new Map(halls.map((h) => [h._id.toString(), h]));

    // Generate line items
    const lineItems: InvoiceLineItem[] = [];

    for (const bookingHall of booking.halls) {
      const hall = hallMap.get(bookingHall.hallId.toString());
      if (hall) {
        lineItems.push({
          description: `${hall.name} - Hall Booking (${booking.eventDate.toLocaleDateString()})`,
          quantity: 1,
          unitPrice: bookingHall.price,
          amount: bookingHall.price,
          taxRate: 18, // GST 18%
          taxAmount: Math.round(bookingHall.price * 0.18),
        });
      }
    }

    // Add additional charges
    for (const charge of booking.additionalCharges) {
      lineItems.push({
        description: `${charge.description}${charge.category ? ` (${charge.category})` : ''}`,
        quantity: charge.quantity || 1,
        unitPrice: charge.amount / (charge.quantity || 1),
        amount: charge.amount,
        taxRate: charge.taxRate,
        taxAmount: charge.taxAmount,
      });
    }

    // Calculate totals
    const subtotal = lineItems.reduce((sum, item) => sum + item.amount, 0);
    const totalTax = lineItems.reduce((sum, item) => sum + (item.taxAmount || 0), 0);
    const totalDiscount = booking.pricing.discount || 0;
    const total = subtotal + totalTax - totalDiscount;

    // Generate invoice number
    const invoiceNumber = await Invoice.generateInvoiceNumber();

    // Create invoice
    const invoice = new Invoice({
      invoiceNumber,
      bookingId: new mongoose.Types.ObjectId(bookingId),
      customerId: new mongoose.Types.ObjectId(customerId),
      organizationId: new mongoose.Types.ObjectId(organizationId),
      customerInfo: {
        name: `${customer.firstName} ${customer.lastName}`,
        email: customer.email,
        phone: customer.phone,
        address: customer.address || {},
        gstin: customer.gstin,
      },
      lineItems: lineItems.map((item) => ({
        ...item,
        total: item.amount + (item.taxAmount || 0) - (item.discount || 0),
      })),
      subtotal,
      taxBreakdown: [
        {
          taxType: 'CGST',
          rate: 9,
          amount: Math.round(totalTax / 2),
        },
        {
          taxType: 'SGST',
          rate: 9,
          amount: Math.round(totalTax / 2),
        },
      ],
      totalTax,
      discount: totalDiscount,
      total,
      amountDue: total - booking.pricing.paidAmount,
      paidAmount: booking.pricing.paidAmount,
      currency: 'INR',
      status: booking.pricing.paidAmount >= total ? 'PAID' : 'ISSUED',
      issueDate: new Date(),
      dueDate,
      notes,
      termsAndConditions: termsAndConditions || this.getDefaultTerms(),
    });

    await invoice.save();

    // Update booking with invoice reference
    booking.invoiceId = invoice._id as mongoose.Types.ObjectId;
    await booking.save();

    logAuditEvent(AUDIT_ACTIONS.INVOICE_GENERATED, createdBy, {
      invoiceId: invoice._id.toString(),
      invoiceNumber,
      bookingId,
      total,
    });

    eventEmitter.emit('invoice:generated', {
      invoiceId: invoice._id.toString(),
      invoiceNumber,
      bookingId,
      customerId,
      totalAmount: total,
      status: 'GENERATED',
    });

    logger.info(`Invoice generated: ${invoiceNumber} for booking ${booking.bookingNumber}`);

    return invoice;
  }

  /**
   * Get default terms and conditions
   */
  private getDefaultTerms(): string {
    return `
1. Payment Terms: Payment is due within 7 days of invoice date unless otherwise specified.
2. Cancellation Policy: Cancellations made within 48 hours of the event date are non-refundable.
3. Liability: The venue is not responsible for personal belongings or damages caused by guests.
4. Decorations: All decorations must be approved in advance and removed after the event.
5. Catering: External catering requires prior approval and is subject to additional charges.
6. Timings: Please adhere to the agreed timings. Extensions may incur additional charges.
7. Disputes: Any disputes shall be subject to the jurisdiction of local courts.
    `.trim();
  }

  /**
   * Get invoice by ID
   */
  async getInvoiceById(invoiceId: string): Promise<IInvoice> {
    const invoice = await Invoice.findById(invoiceId);
    
    if (!invoice || invoice.isDeleted) {
      throw new NotFoundError('Invoice');
    }

    return invoice;
  }

  /**
   * Get invoice by booking ID
   */
  async getInvoiceByBookingId(bookingId: string): Promise<IInvoice | null> {
    return Invoice.findOne({ bookingId, isDeleted: false });
  }

  /**
   * Get customer invoices
   */
  async getCustomerInvoices(
    customerId: string,
    options: { page?: number; limit?: number; status?: string } = {}
  ): Promise<{
    invoices: IInvoice[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    const { page = 1, limit = 10, status } = options;

    const query: any = {
      customerId: new mongoose.Types.ObjectId(customerId),
      isDeleted: false,
    };

    if (status) {
      query.status = status;
    }

    const skip = (page - 1) * limit;

    const [invoices, total] = await Promise.all([
      Invoice.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Invoice.countDocuments(query),
    ]);

    return {
      invoices,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Update invoice status
   */
  async updateInvoiceStatus(
    invoiceId: string,
    status: 'DRAFT' | 'ISSUED' | 'PAID' | 'PARTIALLY_PAID' | 'OVERDUE' | 'CANCELLED' | 'REFUNDED',
    updatedBy: string
  ): Promise<IInvoice> {
    const invoice = await Invoice.findById(invoiceId);
    
    if (!invoice || invoice.isDeleted) {
      throw new NotFoundError('Invoice');
    }

    const previousStatus = invoice.status;
    invoice.status = status;
    invoice.updatedAt = new Date();

    if (status === 'PAID') {
      invoice.paidAt = new Date();
      invoice.paidAmount = invoice.total;
      invoice.amountDue = 0;
    }

    await invoice.save();

    logAuditEvent(AUDIT_ACTIONS.INVOICE_STATUS_UPDATED, updatedBy, {
      invoiceId,
      previousStatus,
      newStatus: status,
    });

    logger.info(`Invoice status updated: ${invoice.invoiceNumber} -> ${status}`);

    return invoice;
  }

  /**
   * Record payment against invoice
   */
  async recordPayment(
    invoiceId: string,
    paymentAmount: number,
    paymentId: string,
    recordedBy: string
  ): Promise<IInvoice> {
    const invoice = await Invoice.findById(invoiceId);
    
    if (!invoice || invoice.isDeleted) {
      throw new NotFoundError('Invoice');
    }

    if (paymentAmount > invoice.amountDue) {
      throw new BadRequestError('Payment amount exceeds amount due');
    }

    invoice.paidAmount += paymentAmount;
    invoice.amountDue -= paymentAmount;
    invoice.paymentId = new mongoose.Types.ObjectId(paymentId);

    if (invoice.amountDue <= 0) {
      invoice.status = 'PAID';
      invoice.paidAt = new Date();
    } else if (invoice.paidAmount > 0) {
      invoice.status = 'PARTIALLY_PAID';
    }

    await invoice.save();

    logAuditEvent(AUDIT_ACTIONS.INVOICE_PAYMENT_RECORDED, recordedBy, {
      invoiceId,
      paymentAmount,
      paymentId,
      newAmountDue: invoice.amountDue,
    });

    logger.info(`Payment recorded for invoice: ${invoice.invoiceNumber}, Amount: ${paymentAmount}`);

    return invoice;
  }

  /**
   * Add line item to invoice
   */
  async addLineItem(
    invoiceId: string,
    lineItem: InvoiceLineItem,
    addedBy: string
  ): Promise<IInvoice> {
    const invoice = await Invoice.findById(invoiceId);
    
    if (!invoice || invoice.isDeleted) {
      throw new NotFoundError('Invoice');
    }

    if (invoice.status === 'PAID') {
      throw new BadRequestError('Cannot modify a paid invoice');
    }

    const total = lineItem.amount + (lineItem.taxAmount || 0) - (lineItem.discount || 0);

    invoice.lineItems.push({
      ...lineItem,
      total,
    } as any);

    // Recalculate totals
    this.recalculateTotals(invoice);
    await invoice.save();

    logAuditEvent(AUDIT_ACTIONS.INVOICE_UPDATED, addedBy, {
      invoiceId,
      action: 'line_item_added',
      lineItem,
    });

    return invoice;
  }

  /**
   * Remove line item from invoice
   */
  async removeLineItem(
    invoiceId: string,
    lineItemIndex: number,
    removedBy: string
  ): Promise<IInvoice> {
    const invoice = await Invoice.findById(invoiceId);
    
    if (!invoice || invoice.isDeleted) {
      throw new NotFoundError('Invoice');
    }

    if (invoice.status === 'PAID') {
      throw new BadRequestError('Cannot modify a paid invoice');
    }

    if (lineItemIndex < 0 || lineItemIndex >= invoice.lineItems.length) {
      throw new BadRequestError('Invalid line item index');
    }

    const removedItem = invoice.lineItems.splice(lineItemIndex, 1);
    this.recalculateTotals(invoice);
    await invoice.save();

    logAuditEvent(AUDIT_ACTIONS.INVOICE_UPDATED, removedBy, {
      invoiceId,
      action: 'line_item_removed',
      removedItem,
    });

    return invoice;
  }

  /**
   * Recalculate invoice totals
   */
  private recalculateTotals(invoice: IInvoice): void {
    invoice.subtotal = invoice.lineItems.reduce((sum, item) => sum + item.amount, 0);
    invoice.totalTax = invoice.lineItems.reduce((sum, item) => sum + (item.taxAmount || 0), 0);
    invoice.total = invoice.subtotal + invoice.totalTax - invoice.discount;
    invoice.amountDue = invoice.total - invoice.paidAmount;

    // Update tax breakdown
    invoice.taxBreakdown = [
      {
        taxType: 'CGST',
        rate: 9,
        amount: Math.round(invoice.totalTax / 2),
      },
      {
        taxType: 'SGST',
        rate: 9,
        amount: Math.round(invoice.totalTax / 2),
      },
    ];
  }

  /**
   * Cancel invoice
   */
  async cancelInvoice(
    invoiceId: string,
    reason: string,
    cancelledBy: string
  ): Promise<IInvoice> {
    const invoice = await Invoice.findById(invoiceId);
    
    if (!invoice || invoice.isDeleted) {
      throw new NotFoundError('Invoice');
    }

    if (invoice.status === 'PAID') {
      throw new BadRequestError('Cannot cancel a paid invoice. Process a refund instead.');
    }

    invoice.status = 'CANCELLED';
    invoice.notes = `${invoice.notes || ''}\n\nCancelled: ${reason}`.trim();
    await invoice.save();

    logAuditEvent(AUDIT_ACTIONS.INVOICE_CANCELLED, cancelledBy, {
      invoiceId,
      invoiceNumber: invoice.invoiceNumber,
      reason,
    });

    logger.info(`Invoice cancelled: ${invoice.invoiceNumber}`);

    return invoice;
  }

  /**
   * Get overdue invoices
   */
  async getOverdueInvoices(organizationId?: string): Promise<IInvoice[]> {
    const query: any = {
      status: { $in: ['ISSUED', 'PARTIALLY_PAID'] },
      dueDate: { $lt: new Date() },
      isDeleted: false,
    };

    if (organizationId) {
      query.organizationId = new mongoose.Types.ObjectId(organizationId);
    }

    const invoices = await Invoice.find(query);

    // Update status to OVERDUE
    for (const invoice of invoices) {
      if (invoice.status !== 'OVERDUE') {
        invoice.status = 'OVERDUE';
        await invoice.save();
      }
    }

    return invoices;
  }

  /**
   * Get invoice statistics
   */
  async getInvoiceStatistics(
    organizationId: string,
    startDate: Date,
    endDate: Date
  ): Promise<{
    totalInvoices: number;
    totalAmount: number;
    paidAmount: number;
    pendingAmount: number;
    overdueAmount: number;
    byStatus: { status: string; count: number; amount: number }[];
  }> {
    const matchStage = {
      organizationId: new mongoose.Types.ObjectId(organizationId),
      createdAt: { $gte: startDate, $lte: endDate },
      isDeleted: false,
    };

    const [aggregation] = await Invoice.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalInvoices: { $sum: 1 },
          totalAmount: { $sum: '$total' },
          paidAmount: { $sum: '$paidAmount' },
          pendingAmount: { $sum: '$amountDue' },
        },
      },
    ]);

    const byStatus = await Invoice.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          amount: { $sum: '$total' },
        },
      },
      {
        $project: {
          status: '$_id',
          count: 1,
          amount: 1,
          _id: 0,
        },
      },
    ]);

    const overdueStats = await Invoice.aggregate([
      {
        $match: {
          ...matchStage,
          status: 'OVERDUE',
        },
      },
      {
        $group: {
          _id: null,
          overdueAmount: { $sum: '$amountDue' },
        },
      },
    ]);

    return {
      totalInvoices: aggregation?.totalInvoices || 0,
      totalAmount: aggregation?.totalAmount || 0,
      paidAmount: aggregation?.paidAmount || 0,
      pendingAmount: aggregation?.pendingAmount || 0,
      overdueAmount: overdueStats[0]?.overdueAmount || 0,
      byStatus,
    };
  }

  /**
   * Generate invoice PDF data (returns data for PDF generation)
   */
  async getInvoicePDFData(invoiceId: string): Promise<{
    invoice: IInvoice;
    organizationDetails: Record<string, unknown>;
  }> {
    const invoice = await Invoice.findById(invoiceId)
      .populate('bookingId')
      .populate('customerId', 'firstName lastName email phone');

    if (!invoice || invoice.isDeleted) {
      throw new NotFoundError('Invoice');
    }

    // TODO: Fetch organization details from organization service
    const organizationDetails = {
      name: 'Bankquet',
      address: 'Sample Address, City, State - 000000',
      phone: '+91 1234567890',
      email: 'info@bankquet.com',
      gstin: 'GSTIN123456789',
      pan: 'ABCDE1234F',
      logo: '/logo.png',
    };

    return {
      invoice,
      organizationDetails,
    };
  }
}

// Export singleton instance
export const invoiceService = new InvoiceService();
export default invoiceService;
