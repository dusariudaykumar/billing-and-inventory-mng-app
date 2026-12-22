import mongoose from 'mongoose';

import { InvoiceStatus, ISalesDoc, ISalesModel } from './interface';

const salesSchema = new mongoose.Schema<ISalesDoc, ISalesModel>(
  {
    invoiceNumber: {
      type: String,
      required: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customers',
      required: true,
    },
    vehicleNumber: {
      type: String,
      required: false,
      default: null,
    },
    invoiceDate: {
      type: Date,
      required: true,
    },
    items: {
      type: [],
      required: true,
    },
    customerPaid: {
      type: Number,
      required: true,
    },
    totalAmount: {
      type: Number,
      required: true,
    },
    dueAmount: {
      type: Number,
      required: true,
    },
    discount: {
      type: Number,
      required: false,
      default: 0,
    },
    status: {
      type: String,
      required: true,
      default: InvoiceStatus.UNPAID,
    },
    paymentMethod: {
      type: String,
      required: false,
    },
    notes: {
      type: String,
      required: false,
    },
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Stores',
      required: true,
      index: true,
    },
    isActive: {
      type: Boolean,
      required: false,
      default: true,
    },
    clientRequestId: {
      type: String,
      required: false,
    },
    // A hash of the details first sent with clientRequestId, so a retry with other details is refused.
    clientRequestFingerprint: {
      type: String,
      required: false,
    },
    // The clientRequestId of each payment added with PATCH, so a retried payment is applied once.
    paymentRequestIds: {
      type: [String],
      default: [],
    },
    // The clientRequestId of each edit saved with PUT, so a retried edit is applied once.
    editRequestIds: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for efficient filtering
salesSchema.index({ storeId: 1, isActive: 1, createdAt: -1 });
// A phone retry carries the same clientRequestId; web invoices have none and are not indexed.
salesSchema.index(
  { storeId: 1, clientRequestId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientRequestId: { $type: 'string' } },
  }
);

const Sales =
  (mongoose.models.Sales as ISalesModel) ||
  mongoose.model<ISalesDoc, ISalesModel>('Sales', salesSchema);

export default Sales;
