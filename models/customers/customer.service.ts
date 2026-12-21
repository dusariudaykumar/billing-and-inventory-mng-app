import Customer from 'models/customers/customer.model';
import { ICustomer } from 'models/customers/interface';
import { InvoiceStatus } from 'models/sales/interface';
import { toPaise } from 'models/sales/invoice-money';
import Sales from 'models/sales/sales.modal';
import mongoose from 'mongoose';

/**
 * Retrieves all customers based on query, pagination, and sorting.
 */
export const getAllCustomers = async (
  storeId: mongoose.Types.ObjectId,
  query: object,
  limit: number,
  page: number,
  search?: string
) => {
  const filter = { isActive: true, storeId, ...query };
  const typedName = search?.trim().split(/\s+/).join(' ').toLowerCase();
  // A customer whose whole name or business name was typed comes first, before newer near matches.
  const isTypedName = {
    $in: [
      typedName ?? null,
      [{ $toLower: '$name' }, { $toLower: '$companyName' }],
    ],
  };
  const [rows, count] = await Promise.all([
    Customer.aggregate([
      { $match: filter },
      { $addFields: { isTypedName } },
      { $sort: { isTypedName: -1, createdAt: -1, _id: -1 } },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      { $project: { isTypedName: 0 } },
    ]),
    Customer.countDocuments(filter),
  ]);
  const customers = rows.map((row) => Customer.hydrate(row));

  return {
    customers,
    totalPages: Math.ceil(count / limit),
    currentPage: page,
    totalResults: count,
  };
};

/**
 * Creates a new customer in the database.
 */
export const createCustomer = async (
  storeId: mongoose.Types.ObjectId,
  payload: ICustomer
) => {
  return await Customer.create({ ...payload, storeId });
};

/**
 * Checks if a customer with the given name and companyName exists.
 */
export const isCustomerExists = async (
  storeId: mongoose.Types.ObjectId,
  name: string,
  companyName: string
) => {
  return !!(await Customer.findOne({
    storeId,
    name,
    companyName,
  }));
};

/**
 * Retrieves a customer by ID.
 */
export const getCustomerById = async (
  storeId: mongoose.Types.ObjectId,
  id: string
) => {
  return await Customer.findOne({ _id: id, storeId });
};

/**
 * Updates a customer by ID with the given payload.
 */
export const updateCustomer = async (
  storeId: mongoose.Types.ObjectId,
  id: string,
  payload: Partial<ICustomer>
) => {
  return await Customer.findOneAndUpdate({ _id: id, storeId }, payload, {
    new: true,
    runValidators: true,
  });
};

/**
 * Deletes a customer by ID.
 */
export const deleteCustomer = async (
  storeId: mongoose.Types.ObjectId,
  id: string
) => {
  return await Customer.findOneAndUpdate(
    { _id: id, storeId },
    { $set: { isActive: false } }
  );
};

/** What one customer still owes, over their active bills. */
export const getCustomerDue = async (
  storeId: mongoose.Types.ObjectId,
  customerId: string
) => {
  const [result] = await Sales.aggregate<{
    dueAmount: number;
    dueBills: number;
  }>([
    {
      $match: {
        storeId,
        customerId: new mongoose.Types.ObjectId(customerId),
        isActive: true,
        dueAmount: { $gt: 0 },
      },
    },
    {
      $group: {
        _id: null,
        dueAmount: { $sum: '$dueAmount' },
        dueBills: { $sum: 1 },
      },
    },
  ]);
  return {
    dueAmount: roundToPaise(result?.dueAmount ?? 0),
    dueBills: result?.dueBills ?? 0,
  };
};

export type DueFilter = 'due' | 'all' | 'recent';

interface CustomerBills {
  dueAmount: number;
  dueBills: number;
  bills: number;
  lastBillDate: Date | null;
  lastBillCreatedAt: Date | null;
}

const NO_BILLS: CustomerBills = {
  dueAmount: 0,
  dueBills: 0,
  bills: 0,
  lastBillDate: null,
  lastBillCreatedAt: null,
};

const roundToPaise = (rupees: number) => toPaise(rupees) / 100;

/** Totals every active invoice of the store by customer, in one pass. */
const getBillsByCustomer = async (storeId: mongoose.Types.ObjectId) => {
  const hasDue = { $gt: ['$dueAmount', 0] };
  const rows = await Sales.aggregate<
    CustomerBills & { _id: mongoose.Types.ObjectId }
  >([
    { $match: { storeId, isActive: true } },
    {
      $group: {
        _id: '$customerId',
        dueAmount: { $sum: { $cond: [hasDue, '$dueAmount', 0] } },
        dueBills: { $sum: { $cond: [hasDue, 1, 0] } },
        bills: { $sum: 1 },
        lastBillDate: { $max: '$invoiceDate' },
        lastBillCreatedAt: { $max: '$createdAt' },
      },
    },
  ]);
  return new Map(
    rows.map(({ _id, ...bills }) => [
      _id.toString(),
      { ...bills, dueAmount: roundToPaise(bills.dueAmount) },
    ])
  );
};

type ListedCustomer = CustomerBills & { companyName: string };

const byDue = (a: ListedCustomer, b: ListedCustomer) =>
  b.dueAmount - a.dueAmount || a.companyName.localeCompare(b.companyName);

const byLastBillSaved = (a: ListedCustomer, b: ListedCustomer) =>
  (b.lastBillCreatedAt?.getTime() ?? 0) - (a.lastBillCreatedAt?.getTime() ?? 0);

/**
 * Lists active customers with what they owe. "due" lists only customers who owe money,
 * largest due first; "all" lists everyone by business name; "recent" lists customers by their last saved bill.
 */
export const getCustomersWithDues = async (
  storeId: mongoose.Types.ObjectId,
  query: object,
  filter: DueFilter,
  limit: number,
  page: number
) => {
  const customerFilter = { isActive: true, storeId, ...query };
  const billsByCustomer = await getBillsByCustomer(storeId);
  const listedIds = Array.from(billsByCustomer)
    .filter(([, bills]) => filter === 'recent' || bills.dueAmount > 0)
    .map(([id]) => new mongoose.Types.ObjectId(id));
  const withBills = <T extends { _id: mongoose.Types.ObjectId }>(
    customer: T
  ) => ({
    ...customer,
    ...(billsByCustomer.get(customer._id.toString()) ?? NO_BILLS),
  });

  const [listed, matchingCount, storeCount, storeDues] = await Promise.all([
    Customer.find({ ...customerFilter, _id: { $in: listedIds } })
      .lean()
      .then((customers) =>
        customers
          .map(withBills)
          .sort(filter === 'recent' ? byLastBillSaved : byDue)
      ),
    Customer.countDocuments(customerFilter),
    Customer.countDocuments({ isActive: true, storeId }),
    getStoreDues(storeId),
  ]);

  const skip = (page - 1) * limit;
  const customers =
    filter !== 'all'
      ? listed.slice(skip, skip + limit)
      : (
          await Customer.find(customerFilter)
            .collation({ locale: 'en', strength: 2 })
            .sort({ companyName: 1, _id: 1 })
            .skip(skip)
            .limit(limit)
            .lean()
        ).map(withBills);
  const count = filter === 'all' ? matchingCount : listed.length;

  return {
    customers,
    totalPages: Math.ceil(count / limit),
    currentPage: page,
    totalResults: count,
    summary: {
      owing: storeDues.owingCustomers,
      all: storeCount,
      totalDue: storeDues.totalDue,
    },
  };
};

/** What the store has to collect: the unpaid bills of customers who are not deleted, and how many of them owe. */
export const getStoreDues = async (storeId: mongoose.Types.ObjectId) => {
  const [result] = await Sales.aggregate<{
    totalDue: number;
    owingCustomers: number;
  }>([
    { $match: { storeId, isActive: true, dueAmount: { $gt: 0 } } },
    { $group: { _id: '$customerId', dueAmount: { $sum: '$dueAmount' } } },
    {
      $lookup: {
        from: Customer.collection.name,
        localField: '_id',
        foreignField: '_id',
        pipeline: [
          { $match: { storeId, isActive: true } },
          { $project: { _id: 1 } },
        ],
        as: 'customer',
      },
    },
    { $match: { customer: { $ne: [] } } },
    {
      $group: {
        _id: null,
        totalDue: { $sum: '$dueAmount' },
        owingCustomers: { $sum: 1 },
      },
    },
  ]);
  return {
    totalDue: roundToPaise(result?.totalDue ?? 0),
    owingCustomers: result?.owingCustomers ?? 0,
  };
};

export const getRecentPaidSales = async (
  storeId: mongoose.Types.ObjectId,
  customerId: string
) => {
  const sales = await Sales.find({
    storeId,
    customerId: new mongoose.Types.ObjectId(customerId),
    isActive: true,
    status: InvoiceStatus.PAID,
  })
    .sort({ invoiceDate: -1, _id: -1 })
    .limit(10)
    .select('invoiceNumber invoiceDate totalAmount items')
    .lean();
  return sales.map((sale) => ({
    id: sale._id,
    invoiceNumber: sale.invoiceNumber,
    date: sale.invoiceDate,
    amount: sale.totalAmount,
    itemCount: sale.items.length,
  }));
};
