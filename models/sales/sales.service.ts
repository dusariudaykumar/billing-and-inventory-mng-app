import {
  ApiRequestError,
  changedOnAnotherDeviceError,
  INVOICE_NUMBER_USED_CODE,
  isDatabaseUnavailable,
  ITEM_REMOVED_FROM_STOCK_CODE,
} from '@/lib/api-error';
import {
  fingerprintOf,
  matchKeptRequest,
  toKeptRequestId,
} from '@/lib/client-request-id';
import logger from '@/lib/logger';
import {
  hasAtMostThreeDecimals,
  quantityAfterAdding,
  isBelowOneGram,
  toMilligrams,
  STOCK_DECIMALS_MESSAGE,
} from '@/lib/stock-quantity';
import {
  deletedBillInvoiceNumberMessage,
  DISCOUNT_BELOW_ZERO_MESSAGE,
  INVOICE_NUMBER_LENGTH_MESSAGE,
  isAboveMaxBillTotal,
  isAboveMaxQuantity,
  isAboveMaxUnitPrice,
  LINE_AMOUNT_BELOW_ZERO_MESSAGE,
  MAX_BILL_TOTAL_MESSAGE,
  MAX_INVOICE_NUMBER_LENGTH,
  MAX_QUANTITY_MESSAGE,
  MAX_UNIT_PRICE_MESSAGE,
  PRICE_BELOW_ZERO_MESSAGE,
  QUANTITY_BELOW_ZERO_MESSAGE,
  usedInvoiceNumberMessage,
} from '@/lib/bill-limits';
import {
  parseOptionalRequestNumber,
  refuseBelowZero,
} from '@/lib/request-numbers';
import { cleanParam, textToMongoRegExpStatements } from '@/lib/mongo-funs';
import { toPhoneConditions } from '@/lib/phone-search';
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
  checkBillAmounts,
  checkEditAmounts,
  getInvoiceBalance,
  paiseOf,
  paymentFingerprintOf,
  toPaise,
} from '@/models/sales/invoice-money';
import Sales from '@/models/sales/sales.modal';
import Store from '@/models/stores/store.model';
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
        { $project: { 'customerInfo.billLock': 0 } },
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

export const INDIA_TIME_ZONE = 'Asia/Kolkata';
// India has no daylight saving time, so its offset is fixed.
export const INDIA_UTC_OFFSET = '+05:30';
const DAY_MS = 24 * 60 * 60 * 1000;

export const toIndiaDay = (date: Date) =>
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
    storeId,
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
  clientRequestId?: string;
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

interface StockMove {
  sold?: Item[];
  returned?: Item[];
}

interface ItemStockChange {
  itemId: mongoose.Types.ObjectId;
  name: string;
  soldQuantity: number;
}

const checkStockLine = (line: Item, isNewQuantity: boolean) => {
  if (
    !line.itemId ||
    !isPositiveNumber(line.quantity) ||
    (isNewQuantity && isBelowOneGram(line.quantity))
  ) {
    throw new ApiRequestError(
      400,
      `${
        line.name || 'A line'
      } needs an item from stock and a quantity above 0.`
    );
  }
  if (isNewQuantity && !hasAtMostThreeDecimals(line.quantity)) {
    throw new ApiRequestError(
      400,
      `The quantity of ${line.name || 'a line'} ${STOCK_DECIMALS_MESSAGE}`
    );
  }
};

const stockLinesOf = (items: Item[]) =>
  items.filter((item) => !item.isCustomService);

const savedLineKey = (line: Item) => `${line.itemId}:${line.quantity}`;

/** Old bills may hold finer quantities: a sold line equal to a saved line of the same item is kept as is. */
const checkSoldLines = (sold: Item[], returned: Item[]) => {
  const unmatchedSavedLines = new Map<string, number>();
  for (const line of stockLinesOf(returned)) {
    const key = savedLineKey(line);
    unmatchedSavedLines.set(key, (unmatchedSavedLines.get(key) ?? 0) + 1);
  }
  for (const line of stockLinesOf(sold)) {
    const key = savedLineKey(line);
    const savedCount = unmatchedSavedLines.get(key) ?? 0;
    if (savedCount > 0) unmatchedSavedLines.set(key, savedCount - 1);
    checkStockLine(line, savedCount === 0);
  }
};

/** Nets sold against returned lines per item, so an unchanged line of a removed item moves nothing. */
const toItemStockChanges = ({ sold = [], returned = [] }: StockMove) => {
  checkSoldLines(sold, returned);
  stockLinesOf(returned).forEach((line) => checkStockLine(line, false));
  const changes = new Map<string, ItemStockChange>();
  const addLines = (lines: Item[], sign: 1 | -1) => {
    for (const line of stockLinesOf(lines)) {
      const key = line.itemId.toString();
      const change = changes.get(key) ?? {
        itemId: line.itemId,
        name: line.name,
        soldQuantity: 0,
      };
      change.soldQuantity += sign * line.quantity;
      changes.set(key, change);
    }
  };
  addLines(sold, 1);
  addLines(returned, -1);
  return Array.from(changes.values()).filter(
    (change) => toMilligrams(change.soldQuantity) !== 0
  );
};

/** Moves the stock of a save, or refuses it whole; a removed item cannot be sold but an old bill can return it. */
const moveStock = async (
  storeId: mongoose.Types.ObjectId,
  stockMove: StockMove,
  session: ClientSession
) => {
  const changes = toItemStockChanges(stockMove);
  if (changes.length === 0) return;

  const result = await Inventory.bulkWrite(
    changes.map((change) => ({
      updateOne: {
        filter: {
          _id: change.itemId,
          storeId,
          ...(change.soldQuantity > 0 && { isActive: true }),
        },
        update: [
          { $set: { quantity: quantityAfterAdding(-change.soldQuantity) } },
        ],
      },
    })),
    { session }
  );
  if (result.matchedCount === changes.length) return;

  const storeItems = await Inventory.find(
    { _id: { $in: changes.map((change) => change.itemId) }, storeId },
    { isActive: 1 }
  )
    .session(session)
    .lean();
  const unmovedChange = changes.find((change) => {
    const storeItem = storeItems.find((item) => item._id.equals(change.itemId));
    return change.soldQuantity > 0 ? !storeItem?.isActive : !storeItem;
  });
  const name = unmovedChange?.name || 'An item';
  if (unmovedChange && unmovedChange.soldQuantity < 0) {
    throw new ApiRequestError(409, `${name} is not an item of this store.`);
  }
  throw new ApiRequestError(
    409,
    `${name} was removed from stock. Reload.`,
    ITEM_REMOVED_FROM_STOCK_CODE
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

const toComparableDate = (value: unknown) => {
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
};

// A service line gets a new random itemId on every save, so it is compared by its name.
const billFingerprintOf = (payload: CreateInvoiceInput) =>
  fingerprintOf({
    customerId: String(payload.customerId),
    lines: (payload.items ?? []).map((line) => ({
      item: line.isCustomService ? `service:${line.name}` : String(line.itemId),
      quantity: line.quantity,
      price: toPaise(line.sellingPrice),
      amount: toPaise(line.amount),
    })),
    discount: toPaise(payload.discount ?? 0),
    total: toPaise(payload.totalAmount),
    invoiceNumber: payload.invoiceNumber,
    invoiceDate: toComparableDate(payload.invoiceDate),
    status: payload.status,
    paid: toPaise(payload.customerPaid),
    paymentMethod: payload.paymentMethod,
  });

/** The one form of an invoice number that is saved and compared: no space of any kind at either end, 1 to 20 characters. */
export const normaliseInvoiceNumber = (invoiceNumber: unknown) => {
  // String.prototype.trim removes every Unicode space, the no-break space included.
  const trimmed = typeof invoiceNumber === 'string' ? invoiceNumber.trim() : '';
  if (!trimmed || trimmed.length > MAX_INVOICE_NUMBER_LENGTH) {
    throw new ApiRequestError(400, INVOICE_NUMBER_LENGTH_MESSAGE);
  }
  return trimmed;
};

const definedOnly = <T extends object>(fields: T) =>
  Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined)
  ) as Partial<T>;

const toCheckedLine = (line: Item): Item => {
  const numbers = {
    sellingPrice: parseOptionalRequestNumber(line.sellingPrice, 'price'),
    quantity: parseOptionalRequestNumber(line.quantity, 'quantity'),
    amount: parseOptionalRequestNumber(line.amount, 'line amount'),
    discount: parseOptionalRequestNumber(line.discount, 'line discount'),
  };
  if (
    numbers.sellingPrice !== undefined &&
    isAboveMaxUnitPrice(numbers.sellingPrice)
  ) {
    throw new ApiRequestError(400, MAX_UNIT_PRICE_MESSAGE);
  }
  if (numbers.quantity !== undefined && isAboveMaxQuantity(numbers.quantity)) {
    throw new ApiRequestError(400, MAX_QUANTITY_MESSAGE);
  }
  refuseBelowZero(numbers.sellingPrice, PRICE_BELOW_ZERO_MESSAGE);
  refuseBelowZero(numbers.quantity, QUANTITY_BELOW_ZERO_MESSAGE);
  refuseBelowZero(numbers.amount, LINE_AMOUNT_BELOW_ZERO_MESSAGE);
  refuseBelowZero(numbers.discount, DISCOUNT_BELOW_ZERO_MESSAGE);
  return { ...line, ...definedOnly(numbers) };
};

/** Reads a bill request's number fields as numbers and applies their limits; the total and paid amount get their lower limit in getInvoiceBalance. */
export const toCheckedBillNumbers = <T extends Partial<ISales>>(body: T): T => {
  const numbers = {
    totalAmount: parseOptionalRequestNumber(body.totalAmount, 'bill total'),
    customerPaid: parseOptionalRequestNumber(body.customerPaid, 'paid amount'),
    discount: parseOptionalRequestNumber(body.discount, 'discount'),
  };
  if (
    numbers.totalAmount !== undefined &&
    isAboveMaxBillTotal(numbers.totalAmount)
  ) {
    throw new ApiRequestError(400, MAX_BILL_TOTAL_MESSAGE);
  }
  refuseBelowZero(numbers.discount, DISCOUNT_BELOW_ZERO_MESSAGE);
  return {
    ...body,
    ...definedOnly(numbers),
    ...(Array.isArray(body.items) && { items: body.items.map(toCheckedLine) }),
  };
};

// Old numbers were saved untrimmed, so the match skips any Unicode space at both ends, as String.prototype.trim does.
const EDGE_SPACES =
  '[\\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*';

// Deleted bills count too: a number is never used twice in a store. The storeId index bounds the scan to one store.
export const usedInvoiceNumberFilter = (
  storeId: mongoose.Types.ObjectId,
  invoiceNumber: string,
  exceptInvoiceId?: mongoose.Types.ObjectId
) => ({
  storeId,
  invoiceNumber: {
    $regex: `^${EDGE_SPACES}${cleanParam(invoiceNumber)}${EDGE_SPACES}$`,
  },
  ...(exceptInvoiceId && { _id: { $ne: exceptInvoiceId } }),
});

const STORE_NOT_FOUND_MESSAGE = 'This store was not found.';
const CUSTOMER_NOT_IN_STORE_MESSAGE =
  'This customer was not found in this store.';

/** Bill saves of one store write this field first, so two of them conflict and the retried one sees the other's number. */
const lockStoreBillNumbers = async (
  storeId: mongoose.Types.ObjectId,
  session: ClientSession
) => {
  const locked = await Store.updateOne(
    { _id: storeId },
    { $inc: { billNumberLock: 1 } },
    { session, timestamps: false }
  );
  if (locked.matchedCount === 0) {
    throw new ApiRequestError(404, STORE_NOT_FOUND_MESSAGE);
  }
};

/** Writes the bill's customer, so the save conflicts with that customer's delete; refuses a customer who is not one of the store's. */
const lockStoreCustomer = async (
  storeId: mongoose.Types.ObjectId,
  customerId: unknown,
  session: ClientSession
) => {
  const isStoreCustomer =
    mongoose.isObjectIdOrHexString(customerId) &&
    (
      await Customer.updateOne(
        { _id: customerId, storeId, isActive: true },
        { $inc: { billLock: 1 } },
        { session, timestamps: false }
      )
    ).matchedCount === 1;
  if (!isStoreCustomer) {
    throw new ApiRequestError(400, CUSTOMER_NOT_IN_STORE_MESSAGE);
  }
};

const DELETED_CUSTOMER_DUE_MESSAGE =
  "The customer of this bill was deleted. Choose an active customer to raise this bill's total.";

/** Refuses a higher due for a deleted customer, which To collect leaves out; writing the customer makes this conflict with a delete at the same moment. */
const refuseDueRaiseForDeletedCustomer = async (
  storeId: mongoose.Types.ObjectId,
  customerId: mongoose.Types.ObjectId,
  session: ClientSession
) => {
  const customer = await Customer.findOneAndUpdate(
    { _id: customerId, storeId },
    { $inc: { billLock: 1 } },
    { session, timestamps: false, projection: { isActive: 1 } }
  ).lean();
  if (!customer?.isActive) {
    throw new ApiRequestError(400, DELETED_CUSTOMER_DUE_MESSAGE);
  }
};

const refuseUsedInvoiceNumber = async (
  storeId: mongoose.Types.ObjectId,
  invoiceNumber: string,
  session: ClientSession,
  exceptInvoiceId?: mongoose.Types.ObjectId
) => {
  const used = await Sales.findOne(
    usedInvoiceNumberFilter(storeId, invoiceNumber, exceptInvoiceId),
    { isActive: 1 }
  )
    .sort({ isActive: -1 })
    .session(session)
    .lean();
  if (!used) return;
  throw new ApiRequestError(
    409,
    used.isActive
      ? usedInvoiceNumberMessage(invoiceNumber)
      : deletedBillInvoiceNumberMessage(invoiceNumber),
    INVOICE_NUMBER_USED_CODE
  );
};

const isUsedInvoiceNumberError = (error: unknown) =>
  error instanceof ApiRequestError &&
  error.status === 409 &&
  error.message.startsWith('Invoice number ');

const PLAIN_DIGITS = `^${EDGE_SPACES}\\d+${EDGE_SPACES}$`;

/** The highest plain-digit number of the store's bills, deleted ones included, plus one, as wide as that number ("0250" gives "0251"); null when that is too long to save. */
export const getNextInvoiceNumber = async (
  storeId: mongoose.Types.ObjectId
): Promise<string | null> => {
  const savedNumbers: string[] = await Sales.distinct('invoiceNumber', {
    storeId,
    invoiceNumber: { $regex: PLAIN_DIGITS },
  });
  let highest: { value: bigint; width: number } | undefined;
  for (const saved of savedNumbers) {
    const digits = saved.trim();
    const value = BigInt(digits);
    if (
      !highest ||
      value > highest.value ||
      (value === highest.value && digits.length > highest.width)
    ) {
      highest = { value, width: digits.length };
    }
  }
  if (!highest) return '1';
  const next = (highest.value + BigInt(1))
    .toString()
    .padStart(highest.width, '0');
  return next.length > MAX_INVOICE_NUMBER_LENGTH ? null : next;
};

// Fields the edit did not send are left out, so they do not change the fingerprint.
const editFingerprintOf = (payload: UpdateInvoiceInput) =>
  fingerprintOf({
    loadedUpdatedAt: payload.updatedAt.toISOString(),
    lines: payload.items?.map((line) => ({
      item: line.isCustomService ? `service:${line.name}` : String(line.itemId),
      quantity: line.quantity,
      price: toPaise(line.sellingPrice),
      amount: toPaise(line.amount),
    })),
    customerId:
      payload.customerId === undefined ? undefined : String(payload.customerId),
    discount:
      payload.discount === undefined ? undefined : toPaise(payload.discount),
    total:
      payload.totalAmount === undefined
        ? undefined
        : toPaise(payload.totalAmount),
    paid:
      payload.customerPaid === undefined
        ? undefined
        : toPaise(payload.customerPaid),
    invoiceNumber: payload.invoiceNumber,
    invoiceDate:
      payload.invoiceDate === undefined
        ? undefined
        : toComparableDate(payload.invoiceDate),
    vehicleNumber: payload.vehicleNumber,
    paymentMethod: payload.paymentMethod,
    notes: payload.notes,
  });

const EDIT_REQUEST_KEY_REUSED_CODE = 'EDIT_REQUEST_KEY_REUSED';

const CHANGED_EDIT_REQUEST_MESSAGE =
  'These changes were already saved with different details. Reload the bill to see what was saved.';

const CHANGED_BILL_REQUEST_MESSAGE =
  'This bill was already saved before your change. Open it from Bills to change it.';

/** Saves the invoice and takes its stock in one transaction; a repeated clientRequestId returns the saved invoice. */
export const createInvoice = async (
  storeId: mongoose.Types.ObjectId,
  payload: CreateInvoiceInput
) => {
  const { clientRequestId } = payload;
  const clientRequestFingerprint = clientRequestId
    ? billFingerprintOf(payload)
    : undefined;
  const findSaved = async () => {
    // $type matches the unique index's partial filter, so the look-up uses that index.
    const saved = await Sales.findOne({
      storeId,
      clientRequestId: { $eq: clientRequestId, $type: 'string' },
    });
    // Bills saved before fingerprints have none, and keep replaying.
    if (
      saved?.clientRequestFingerprint &&
      saved.clientRequestFingerprint !== clientRequestFingerprint
    ) {
      throw new ApiRequestError(409, CHANGED_BILL_REQUEST_MESSAGE);
    }
    return saved;
  };
  // A repeat reads its reply outside a transaction; a failure there answers 5xx and the same key can be sent again.
  const repeatOf = async (saved: ISalesDoc) => ({
    invoice: saved,
    extras: await getCreatedInvoiceExtras(storeId, saved),
    isRepeat: true,
  });
  if (clientRequestId) {
    await waitForRequestKeyIndex();
    const saved = await findSaved();
    if (saved) return repeatOf(saved);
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
  const invoiceNumber = normaliseInvoiceNumber(payload.invoiceNumber);
  const balance = getInvoiceBalance(totalAmount, customerPaid);
  const formattedItems = formatItems(items);
  checkBillAmounts({
    lines: formattedItems,
    savedLines: [],
    discount: info.discount ?? 0,
    totalAmount,
  });

  try {
    return await runInTransaction(async (session) => {
      await lockStoreBillNumbers(storeId, session);
      await refuseUsedInvoiceNumber(storeId, invoiceNumber, session);
      await lockStoreCustomer(storeId, customerId, session);
      await moveStock(storeId, { sold: formattedItems }, session);
      const [created] = await Sales.create(
        [
          {
            ...info,
            ...balance,
            invoiceNumber,
            customerId: new mongoose.Types.ObjectId(customerId),
            items: formattedItems,
            storeId,
            clientRequestFingerprint,
          },
        ],
        { session }
      );
      // Read in the save, so a failed read aborts it: a 5xx then always means nothing was saved.
      const extras = await getCreatedInvoiceExtras(storeId, created, session);
      return { invoice: created, extras, isRepeat: false };
    });
  } catch (error) {
    // A retry sent alongside the first copy finds the bill saved: its key or its number is then taken.
    if (
      clientRequestId &&
      (isDuplicateKeyError(error) || isUsedInvoiceNumberError(error))
    ) {
      const saved = await findSaved();
      if (saved) return repeatOf(saved);
    }
    throw error;
  }
};

/** Saves an edit made from the copy loaded at `updatedAt`; stock moves only when the items are sent. A repeated clientRequestId returns the bill as it is now. */
export const updateInvoice = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId,
  payload: UpdateInvoiceInput
) => {
  const { clientRequestId } = payload;
  const editFingerprint = clientRequestId
    ? editFingerprintOf(payload)
    : undefined;
  return runInTransaction(async (session) => {
    const existing = await Sales.findOne({
      _id: id,
      storeId,
      isActive: true,
    }).session(session);
    if (!existing) {
      throw new ApiRequestError(404, INVOICE_NOT_FOUND_MESSAGE);
    }
    // Checked before the stale-copy check: a saved edit moved updatedAt, so its retry would look stale.
    if (clientRequestId && editFingerprint) {
      const keptMatch = matchKeptRequest(
        existing.editRequestIds,
        clientRequestId,
        editFingerprint
      );
      if (keptMatch === 'same') return { invoice: existing, isRepeat: true };
      if (keptMatch === 'different') {
        throw new ApiRequestError(
          409,
          CHANGED_EDIT_REQUEST_MESSAGE,
          EDIT_REQUEST_KEY_REUSED_CODE
        );
      }
    }
    if (existing.updatedAt.getTime() !== payload.updatedAt.getTime()) {
      throw changedOnAnotherDeviceError();
    }

    const changes: Partial<ISales> = pick(payload, EDITABLE_INVOICE_FIELDS);
    const savedNumber = existing.invoiceNumber.trim();
    const isSameNumber =
      typeof payload.invoiceNumber === 'string' &&
      payload.invoiceNumber.trim() === savedNumber;
    // An old bill may hold a number longer than 20 characters; it stays editable while its number stays.
    if (isSameNumber) changes.invoiceNumber = savedNumber;
    else if (payload.invoiceNumber !== undefined) {
      changes.invoiceNumber = normaliseInvoiceNumber(payload.invoiceNumber);
      await lockStoreBillNumbers(storeId, session);
      await refuseUsedInvoiceNumber(
        storeId,
        changes.invoiceNumber,
        session,
        id
      );
    }
    // A bill keeps its customer after that customer is deleted; only a new customer must be one of the store's.
    const isNewCustomer =
      payload.customerId !== undefined &&
      String(payload.customerId) !== existing.customerId.toString();
    if (isNewCustomer) {
      await lockStoreCustomer(storeId, payload.customerId, session);
    }
    if (payload.items) changes.items = formatItems(payload.items);
    const discount = payload.discount ?? existing.discount ?? 0;
    const { keepsSavedMoney } = checkEditAmounts({
      lines: changes.items ?? existing.items,
      discount,
      totalAmount: payload.totalAmount,
      saved: existing,
    });
    const isPaidChanged =
      payload.customerPaid !== undefined &&
      toPaise(payload.customerPaid) !== toPaise(existing.customerPaid);
    if (keepsSavedMoney) {
      delete changes.items;
      delete changes.discount;
      if (isPaidChanged) {
        Object.assign(
          changes,
          getInvoiceBalance(existing.totalAmount, payload.customerPaid)
        );
      }
    } else {
      Object.assign(
        changes,
        getInvoiceBalance(
          payload.totalAmount ?? existing.totalAmount,
          payload.customerPaid ?? existing.customerPaid
        )
      );
    }
    const dueAfterEdit = changes.dueAmount ?? existing.dueAmount;
    if (toPaise(dueAfterEdit) > toPaise(existing.dueAmount) && !isNewCustomer) {
      await refuseDueRaiseForDeletedCustomer(
        storeId,
        existing.customerId,
        session
      );
    }
    if (changes.items) {
      await moveStock(
        storeId,
        { sold: changes.items, returned: existing.items },
        session
      );
    }

    const invoice = await Sales.findOneAndUpdate(
      { _id: id, storeId },
      {
        $set: changes,
        ...(clientRequestId &&
          editFingerprint && {
            $push: {
              editRequestIds: toKeptRequestId(clientRequestId, editFingerprint),
            },
          }),
      },
      { new: true, runValidators: true, session }
    );
    return { invoice, isRepeat: false };
  });
};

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
    await moveStock(storeId, { returned: deleted.items }, session);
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
  const amountPaise = toPaise(amount);
  const { filter, pipeline } = buildAddPaymentUpdate(
    amountPaise,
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
  const keptMatch = matchKeptRequest(
    invoice.paymentRequestIds,
    clientRequestId,
    paymentFingerprintOf(amountPaise, paymentMethod)
  );
  if (keptMatch === 'same') return invoice;
  if (keptMatch === 'different') {
    throw new ApiRequestError(
      409,
      'This payment was already recorded with a different amount. Reload the bill to see it.'
    );
  }
  throw new ApiRequestError(
    400,
    `The amount is more than the due of ${invoice.dueAmount.toFixed(2)}.`
  );
};

const INVOICE_CUSTOMER_FIELDS = '-createdAt -updatedAt -__v';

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
      select: INVOICE_CUSTOMER_FIELDS,
    });
    return sales;
  } catch (error: any) {
    throw new Error(`Error fetching invoice: ${error?.message}`, {
      cause: error,
    });
  }
};

/** The bill as `getSalesById` returns it, plus its customer's unpaid bills, in two database trips. */
export const getInvoiceWithCustomerDues = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId
) => {
  const invoice = await Sales.findOne({ _id: id, storeId, isActive: true });
  if (!invoice) return null;
  const customerId = invoice.customerId.toString();
  const [customer, customerDues] = await Promise.all([
    Customer.findOne({ _id: customerId, storeId }).select(
      INVOICE_CUSTOMER_FIELDS
    ),
    getUnpaidInvoicesByCustomerId(storeId, customerId),
  ]);
  return { ...invoice.toJSON(), customerId: customer, customerDues };
};

/** What a new bill's reply adds: its customer with their unpaid bills, and the stock items on it with their counts after the sale. */
const getCreatedInvoiceExtras = async (
  storeId: mongoose.Types.ObjectId,
  invoice: ISalesDoc,
  session?: ClientSession
) => {
  const itemIds = invoice.items
    .filter((line) => !line.isCustomService)
    .map((line) => line.itemId);
  const customerId = invoice.customerId.toString();
  // One after another: a transaction's session takes one operation at a time.
  const customer = await Customer.findOne({ _id: customerId, storeId })
    .select(INVOICE_CUSTOMER_FIELDS)
    .session(session ?? null);
  const customerDues = await getUnpaidInvoicesByCustomerId(
    storeId,
    customerId,
    session
  );
  const stockAfterSave = await Inventory.find({
    _id: { $in: itemIds },
    storeId,
  }).session(session ?? null);
  return { customer, customerDues, stockAfterSave };
};

export const getUnpaidInvoicesByCustomerId = async (
  storeId: mongoose.Types.ObjectId,
  customerId: string,
  session?: ClientSession
) => {
  try {
    const unpaidInvoices = await Sales.find({
      storeId,
      customerId: new mongoose.Types.ObjectId(customerId),
      status: { $in: [InvoiceStatus.UNPAID, InvoiceStatus.PARTIALLY_PAID] },
      isActive: true,
    })
      .sort({ invoiceDate: -1 })
      .session(session ?? null);

    const totalInvoiceAmount = unpaidInvoices.reduce(
      (sum, invoice) => sum + invoice.totalAmount,
      0
    );

    const totalDueAmount = unpaidInvoices.reduce(
      (sum, invoice) => sum + invoice.dueAmount,
      0
    );

    return {
      invoices: unpaidInvoices.map((invoice) => ({
        id: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        date: invoice.invoiceDate,
        totalAmount: invoice.totalAmount,
        customerPaid: invoice.customerPaid,
        dueAmount: invoice.dueAmount,
        status: invoice.status,
      })),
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
