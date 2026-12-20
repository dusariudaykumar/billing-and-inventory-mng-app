import {
  ApiRequestError,
  CHANGED_ON_ANOTHER_DEVICE_MESSAGE,
} from '@/lib/api-error';
import { textToMongoRegExpStatements } from '@/lib/mongo-funs';
import { runInTransaction } from '@/lib/transaction';
import Customer from '@/models/customers/customer.model';
import Inventory from '@/models/inventory/inventory.model';
import {
  InvoiceStatus,
  ISales,
  ISalesDoc,
  Item,
  PaymentMethods,
} from '@/models/sales/interface';
import {
  buildAddPaymentUpdate,
  getInvoiceBalance,
  toPaise,
} from '@/models/sales/invoice-money';
import Sales from '@/models/sales/sales.modal';
import pick from 'lodash/pick';
import mongoose, { ClientSession } from 'mongoose';

interface SalesListOptions {
  search: string | undefined;
  page: number;
  limit: number;
}

/**
 * Fetch one page of sales, newest first, with each invoice's customer.
 */
export const getAllSales = async (
  storeId: mongoose.Types.ObjectId,
  { search, page, limit }: SalesListOptions
) => {
  try {
    const filter = await buildSalesListFilter(storeId, search);
    const [sales, totalResults] = await Promise.all([
      Sales.aggregate([
        { $match: filter },
        { $sort: { createdAt: -1 } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        {
          $lookup: {
            from: 'customers',
            localField: 'customerId',
            foreignField: '_id',
            as: 'customerInfo',
          },
        },
        {
          $unwind: { path: '$customerInfo', preserveNullAndEmptyArrays: true },
        },
      ]),
      Sales.countDocuments(filter),
    ]);
    return {
      sales,
      totalPages: Math.ceil(totalResults / limit),
      current: page,
      totalResults,
    };
  } catch (error: any) {
    throw new Error(`Error fetching sales data: ${error?.message}`, {
      cause: error,
    });
  }
};

const buildSalesListFilter = async (
  storeId: mongoose.Types.ObjectId,
  search: string | undefined
): Promise<mongoose.FilterQuery<ISalesDoc>> => {
  const activeStoreSales = { isActive: true, storeId };
  const customerNameConditions = textToMongoRegExpStatements('name', search);
  if (customerNameConditions.length === 0) return activeStoreSales;

  const matchingCustomerIds = await Customer.distinct('_id', {
    $or: customerNameConditions,
  });
  return {
    ...activeStoreSales,
    $or: [
      { customerId: { $in: matchingCustomerIds } },
      ...textToMongoRegExpStatements('invoiceNumber', search),
    ],
  };
};

const INVOICE_NOT_FOUND_MESSAGE = 'Invoice not found.';

const EDITABLE_INVOICE_FIELDS = [
  'invoiceNumber',
  'customerId',
  'vehicleNumber',
  'invoiceDate',
  'discount',
  'paymentMethod',
  'notes',
] as const;

export interface CreateInvoiceInput extends ISales {
  clientRequestId?: string;
}

export interface UpdateInvoiceInput extends Partial<ISales> {
  updatedAt: Date;
}

const toItemObjectId = (itemId: Item['itemId'] | string) => {
  if (typeof itemId !== 'string') return itemId;
  return itemId.startsWith('custom-')
    ? new mongoose.Types.ObjectId()
    : new mongoose.Types.ObjectId(itemId);
};

const formatItems = (items: Item[]): Item[] =>
  items.map(({ itemId, isCustomService, ...rest }) => ({
    ...rest,
    itemId: toItemObjectId(itemId),
    isCustomService: isCustomService || false,
  }));

const moveStock = async (
  storeId: mongoose.Types.ObjectId,
  items: Item[],
  direction: 1 | -1,
  session: ClientSession
) => {
  const updates = items
    .filter((item) => !item.isCustomService)
    .map((item) => ({
      updateOne: {
        filter: { _id: item.itemId, storeId },
        update: { $inc: { quantity: direction * item.quantity } },
      },
    }));
  if (updates.length > 0) {
    await Inventory.bulkWrite(updates, { session });
  }
};

const isDuplicateKeyError = (error: unknown) =>
  (error as { code?: number })?.code === 11000;

/** Saves the invoice and takes its stock in one transaction; a repeated clientRequestId returns the saved invoice. */
export const createInvoice = async (
  storeId: mongoose.Types.ObjectId,
  payload: CreateInvoiceInput
) => {
  const { clientRequestId } = payload;
  const findSaved = () => Sales.findOne({ storeId, clientRequestId });
  if (clientRequestId) {
    const saved = await findSaved();
    if (saved) return { invoice: saved, isRepeat: true };
  }

  const {
    customerId,
    items,
    totalAmount,
    customerPaid,
    dueAmount: _clientDue,
    status: _clientStatus,
    isActive: _isActive,
    ...info
  } = payload;
  const balance = getInvoiceBalance(totalAmount, customerPaid);
  const formattedItems = formatItems(items);

  try {
    const invoice = await runInTransaction(async (session) => {
      await moveStock(storeId, formattedItems, -1, session);
      const [created] = await Sales.create(
        [
          {
            ...info,
            ...balance,
            customerId: new mongoose.Types.ObjectId(customerId),
            items: formattedItems,
            storeId,
          },
        ],
        { session }
      );
      return created;
    });
    return { invoice, isRepeat: false };
  } catch (error) {
    if (clientRequestId && isDuplicateKeyError(error)) {
      const saved = await findSaved();
      if (saved) return { invoice: saved, isRepeat: true };
    }
    throw error;
  }
};

/** Saves an edit made from the copy loaded at `updatedAt`; stock moves only when the items are sent. */
export const updateInvoice = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId,
  payload: UpdateInvoiceInput
) =>
  runInTransaction(async (session) => {
    const existing = await Sales.findOne({
      _id: id,
      storeId,
      isActive: true,
    }).session(session);
    if (!existing) {
      throw new ApiRequestError(404, INVOICE_NOT_FOUND_MESSAGE);
    }
    if (existing.updatedAt.getTime() !== payload.updatedAt.getTime()) {
      throw new ApiRequestError(409, CHANGED_ON_ANOTHER_DEVICE_MESSAGE);
    }

    const changes: Partial<ISales> = {
      ...pick(payload, EDITABLE_INVOICE_FIELDS),
      ...getInvoiceBalance(
        payload.totalAmount ?? existing.totalAmount,
        payload.customerPaid ?? existing.customerPaid
      ),
    };
    if (payload.items) {
      changes.items = formatItems(payload.items);
      await moveStock(storeId, existing.items, 1, session);
      await moveStock(storeId, changes.items, -1, session);
    }

    return Sales.findOneAndUpdate(
      { _id: id, storeId },
      { $set: changes },
      { new: true, runValidators: true, session }
    );
  });

/** Marks the invoice deleted and returns its stock once, in one transaction. */
export const deleteInvoice = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId
) =>
  runInTransaction(async (session) => {
    const deleted = await Sales.findOneAndUpdate(
      { _id: id, storeId, isActive: true },
      { $set: { isActive: false } },
      { session }
    );
    if (!deleted) {
      throw new ApiRequestError(404, INVOICE_NOT_FOUND_MESSAGE);
    }
    await moveStock(storeId, deleted.items, 1, session);
    return deleted;
  });

export const addPayment = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId,
  amount: number,
  paymentMethod: PaymentMethods
) => {
  const { fitsInDue, pipeline } = buildAddPaymentUpdate(
    toPaise(amount),
    paymentMethod
  );
  const paid = await Sales.findOneAndUpdate(
    { _id: id, storeId, isActive: true, ...fitsInDue },
    pipeline,
    { new: true }
  );
  if (paid) return paid;

  const invoice = await Sales.findOne({ _id: id, storeId, isActive: true });
  if (!invoice) {
    throw new ApiRequestError(404, INVOICE_NOT_FOUND_MESSAGE);
  }
  throw new ApiRequestError(
    400,
    `The amount is more than the due of ${invoice.dueAmount.toFixed(2)}.`
  );
};

export const getSalesById = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId
) => {
  try {
    const sales = await Sales.findOne({
      _id: id,
      storeId,
    }).populate({
      path: 'customerId',
      select: '-createdAt -updatedAt -__v',
    });
    return sales;
  } catch (error: any) {
    throw new Error(`Error fetching invoice: ${error?.message}`, {
      cause: error,
    });
  }
};

export const getUnpaidInvoicesByCustomerId = async (
  storeId: mongoose.Types.ObjectId,
  customerId: string
) => {
  try {
    const unpaidInvoices = await Sales.find({
      storeId,
      customerId: new mongoose.Types.ObjectId(customerId),
      status: { $in: [InvoiceStatus.UNPAID, InvoiceStatus.PARTIALLY_PAID] },
      isActive: true,
    }).sort({ invoiceDate: -1 });

    // Calculate total stats
    const totalInvoiceAmount = unpaidInvoices.reduce(
      (sum, invoice) => sum + invoice.totalAmount,
      0
    );

    const totalDueAmount = unpaidInvoices.reduce(
      (sum, invoice) => sum + invoice.dueAmount,
      0
    );

    return {
      invoices: unpaidInvoices,
      stats: {
        totalInvoiceAmount,
        totalDueAmount,
        invoiceCount: unpaidInvoices.length,
      },
    };
  } catch (error: any) {
    throw new Error(`Error fetching unpaid invoices: ${error?.message}`, {
      cause: error,
    });
  }
};
