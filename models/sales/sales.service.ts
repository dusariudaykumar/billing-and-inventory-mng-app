import {
  ApiRequestError,
  CHANGED_ON_ANOTHER_DEVICE_MESSAGE,
  isDatabaseUnavailable,
} from '@/lib/api-error';
import logger from '@/lib/logger';
import {
  stripQuotes,
  textToMongoRegExpStatements,
  tokenizeString,
} from '@/lib/mongo-funs';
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
  paiseOf,
  toPaise,
} from '@/models/sales/invoice-money';
import Sales from '@/models/sales/sales.modal';
import pick from 'lodash/pick';
import mongoose, { ClientSession } from 'mongoose';

export type SalesListSort = 'createdAt' | 'invoiceDate';

interface SalesListOptions {
  search: string | undefined;
  page: number;
  limit: number;
  sort: SalesListSort;
}

// invoiceDate repeats (the web saves the date alone), so _id keeps pages from splitting or repeating bills.
const SALES_LIST_ORDER = {
  createdAt: { createdAt: -1 },
  invoiceDate: { invoiceDate: -1, _id: -1 },
} as const;

/**
 * Fetch one page of sales with each invoice's customer, newest first by creation or by invoice date.
 * By invoice date, the page also carries the totals of each of its days.
 */
export const getAllSales = async (
  storeId: mongoose.Types.ObjectId,
  { search, page, limit, sort }: SalesListOptions
) => {
  try {
    const filter = await buildSalesListFilter(storeId, search);
    const [sales, totalResults] = await Promise.all([
      Sales.aggregate([
        { $match: filter },
        { $sort: SALES_LIST_ORDER[sort] },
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
      ...(sort === 'invoiceDate' && {
        dayTotals: await getDayTotals(storeId, sales),
      }),
    };
  } catch (error: any) {
    throw new Error(`Error fetching sales data: ${error?.message}`, {
      cause: error,
    });
  }
};

const INDIA_TIME_ZONE = 'Asia/Kolkata';
// India has no daylight saving time, so its offset is fixed.
const INDIA_UTC_OFFSET = '+05:30';
const DAY_MS = 24 * 60 * 60 * 1000;

const toIndiaDay = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: INDIA_TIME_ZONE }).format(date);

/** For each India day on the page, the total and count of all the store's active bills that day, not only the page's. */
const getDayTotals = async (
  storeId: mongoose.Types.ObjectId,
  sales: { invoiceDate: Date }[]
) => {
  const days = Array.from(
    new Set(sales.map((sale) => toIndiaDay(sale.invoiceDate)))
  );
  if (days.length === 0) return [];

  const startOfDay = (day: string) =>
    new Date(`${day}T00:00:00${INDIA_UTC_OFFSET}`);
  const totals = await Sales.aggregate<{
    _id: string;
    totalPaise: number;
    billCount: number;
  }>([
    {
      $match: {
        storeId,
        isActive: true,
        invoiceDate: {
          $gte: startOfDay(days[days.length - 1]),
          $lt: new Date(startOfDay(days[0]).getTime() + DAY_MS),
        },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$invoiceDate',
            timezone: INDIA_TIME_ZONE,
          },
        },
        totalPaise: { $sum: paiseOf('$totalAmount') },
        billCount: { $sum: 1 },
      },
    },
  ]);
  return days.map((day) => {
    const total = totals.find((row) => row._id === day);
    return {
      day,
      totalAmount: (total?.totalPaise ?? 0) / 100,
      billCount: total?.billCount ?? 0,
    };
  });
};

// A phone is stored as typed, such as "98765 43210", so spaces and dashes between the searched digits are optional.
const toPhoneConditions = (search: string | undefined) =>
  tokenizeString(search)
    .map(stripQuotes)
    .filter((token) => /^[+\d\s-]*\d[+\d\s-]*$/.test(token))
    .map((token) => ({
      'contactDetails.phone': {
        $regex: new RegExp(token.replace(/\D/g, '').split('').join('[\\s-]*')),
      },
    }));

const buildSalesListFilter = async (
  storeId: mongoose.Types.ObjectId,
  search: string | undefined
): Promise<mongoose.FilterQuery<ISalesDoc>> => {
  const activeStoreSales = { isActive: true, storeId };
  const customerConditions = [
    ...textToMongoRegExpStatements('name', search),
    ...textToMongoRegExpStatements('companyName', search),
    ...toPhoneConditions(search),
  ];
  if (customerConditions.length === 0) return activeStoreSales;

  const matchingCustomerIds = await Customer.distinct('_id', {
    $or: customerConditions,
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

// A service line has no stock item, so the web gives it a made-up id such as "custom-1".
const toItemObjectId = (
  itemId: Item['itemId'] | string | undefined,
  isCustomService: boolean
) => {
  if (typeof itemId !== 'string') return itemId;
  if (mongoose.isObjectIdOrHexString(itemId)) {
    return new mongoose.Types.ObjectId(itemId);
  }
  return isCustomService ? new mongoose.Types.ObjectId() : undefined;
};

const formatItems = (items: Item[]): Item[] =>
  items.map(({ itemId, isCustomService = false, ...rest }) => ({
    ...rest,
    itemId: toItemObjectId(itemId, isCustomService) as Item['itemId'],
    isCustomService,
  }));

const isPositiveNumber = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

/** Moves the stock of every non-service line, or refuses the whole bill when a line cannot move its stock. */
const moveStock = async (
  storeId: mongoose.Types.ObjectId,
  items: Item[],
  direction: 1 | -1,
  session: ClientSession
) => {
  const stockLines = items.filter((item) => !item.isCustomService);
  const invalidLine = stockLines.find(
    (line) => !line.itemId || !isPositiveNumber(line.quantity)
  );
  if (invalidLine) {
    throw new ApiRequestError(
      400,
      `${
        invalidLine.name || 'A line'
      } needs an item from stock and a quantity above 0.`
    );
  }
  if (stockLines.length === 0) return;

  const result = await Inventory.bulkWrite(
    stockLines.map((line) => ({
      updateOne: {
        filter: { _id: line.itemId, storeId, isActive: true },
        update: { $inc: { quantity: direction * line.quantity } },
      },
    })),
    { session }
  );
  if (result.matchedCount === stockLines.length) return;

  const activeItemIds = await Inventory.distinct('_id', {
    _id: { $in: stockLines.map((line) => line.itemId) },
    storeId,
    isActive: true,
  }).session(session);
  const removedLine = stockLines.find(
    (line) => !activeItemIds.some((id) => id.equals(line.itemId))
  );
  throw new ApiRequestError(
    409,
    `${removedLine?.name || 'An item'} was removed from stock. Reload.`
  );
};

const isDuplicateKeyError = (error: unknown) =>
  (error as { code?: number })?.code === 11000;

const REQUEST_KEY_INDEX_WAIT_MS = 5000;
let requestKeyIndexBuild: Promise<unknown> | null = null;

/** A create with a clientRequestId is safe only once the unique (storeId, clientRequestId) index exists. */
const waitForRequestKeyIndex = async () => {
  // Mongoose keeps a failed build's rejection, so a later request builds the indexes again itself.
  requestKeyIndexBuild ??= Sales.init()
    .catch(() => Sales.createIndexes())
    .catch((error) => {
      requestKeyIndexBuild = null;
      throw error;
    });
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(
      () =>
        reject(
          new Error(
            `The unique index on (storeId, clientRequestId) was not built within ${REQUEST_KEY_INDEX_WAIT_MS} ms.`
          )
        ),
      REQUEST_KEY_INDEX_WAIT_MS
    );
  });
  try {
    await Promise.race([requestKeyIndexBuild, timeout]);
  } catch (error) {
    if (isDatabaseUnavailable(error)) throw error;
    logger(error, 'The duplicate-bill index is not ready:');
    throw new ApiRequestError(
      503,
      'The bill was not saved because the server cannot check for duplicate bills yet. Try again in a minute.'
    );
  } finally {
    clearTimeout(timer);
  }
};

/** Saves the invoice and takes its stock in one transaction; a repeated clientRequestId returns the saved invoice. */
export const createInvoice = async (
  storeId: mongoose.Types.ObjectId,
  payload: CreateInvoiceInput
) => {
  const { clientRequestId } = payload;
  const findSaved = () => Sales.findOne({ storeId, clientRequestId });
  if (clientRequestId) {
    await waitForRequestKeyIndex();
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

/** Adds a payment once per clientRequestId; a repeated key returns the invoice as it is now. */
export const addPayment = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId,
  amount: number,
  paymentMethod: PaymentMethods,
  clientRequestId: string
) => {
  const { filter, pipeline } = buildAddPaymentUpdate(
    toPaise(amount),
    paymentMethod,
    clientRequestId
  );
  const paid = await Sales.findOneAndUpdate(
    { _id: id, storeId, isActive: true, ...filter },
    pipeline,
    { new: true }
  );
  if (paid) return paid;

  const invoice = await Sales.findOne({ _id: id, storeId, isActive: true });
  if (!invoice) {
    throw new ApiRequestError(404, INVOICE_NOT_FOUND_MESSAGE);
  }
  if (invoice.paymentRequestIds?.includes(clientRequestId)) return invoice;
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
      isActive: true,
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
