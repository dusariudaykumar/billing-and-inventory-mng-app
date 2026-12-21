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
  page: number
) => {
  const filter = { isActive: true, storeId, ...query };
  const customers = await Customer.find(filter)
    .limit(limit)
    .skip((page - 1) * limit)
    .sort({ createdAt: -1 });

  const count = await Customer.countDocuments(filter);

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
  const [result] = await Sales.aggregate<{ dueAmount: number; dueBills: number }>([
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

export type DueFilter = 'due' | 'all';

interface CustomerBills {
  dueAmount: number;
  dueBills: number;
  bills: number;
  lastBillDate: Date | null;
}

const NO_BILLS: CustomerBills = {
  dueAmount: 0,
  dueBills: 0,
  bills: 0,
  lastBillDate: null,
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

/**
 * Lists active customers with what they owe. "due" lists only customers who owe money,
 * largest due first; "all" lists everyone by business name.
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
  const owingIds = Array.from(billsByCustomer)
    .filter(([, bills]) => bills.dueAmount > 0)
    .map(([id]) => new mongoose.Types.ObjectId(id));
  const withBills = <T extends { _id: mongoose.Types.ObjectId }>(
    customer: T
  ) => ({
    ...customer,
    ...(billsByCustomer.get(customer._id.toString()) ?? NO_BILLS),
  });

  const [owing, matchingCount, storeCount, storeDues] = await Promise.all([
    Customer.find({ ...customerFilter, _id: { $in: owingIds } })
      .lean()
      .then((customers) =>
        customers
          .map(withBills)
          .sort(
            (a, b) =>
              b.dueAmount - a.dueAmount ||
              a.companyName.localeCompare(b.companyName)
          )
      ),
    Customer.countDocuments(customerFilter),
    Customer.countDocuments({ isActive: true, storeId }),
    getStoreDues(storeId),
  ]);

  const skip = (page - 1) * limit;
  const customers =
    filter === 'due'
      ? owing.slice(skip, skip + limit)
      : (
          await Customer.find(customerFilter)
            .collation({ locale: 'en', strength: 2 })
            .sort({ companyName: 1, _id: 1 })
            .skip(skip)
            .limit(limit)
            .lean()
        ).map(withBills);
  const count = filter === 'due' ? owing.length : matchingCount;

  return {
    customers,
    totalPages: Math.ceil(count / limit),
    currentPage: page,
    totalResults: count,
    summary: {
      owing: storeDues.owingCustomers,
      all: storeCount,
      totalDue: storeDues.totalDue,
      deletedCustomersDue: storeDues.deletedCustomersDue,
    },
  };
};

/**
 * What the store has to collect: every unpaid bill, also of deleted customers, and the part
 * that deleted customers owe. Counts only customers who are not deleted.
 */
export const getStoreDues = async (storeId: mongoose.Types.ObjectId) => {
  const [result] = await Sales.aggregate<{
    totalDue: number;
    deletedCustomersDue: number;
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
    { $addFields: { isDeleted: { $eq: [{ $size: '$customer' }, 0] } } },
    {
      $group: {
        _id: null,
        totalDue: { $sum: '$dueAmount' },
        deletedCustomersDue: {
          $sum: { $cond: ['$isDeleted', '$dueAmount', 0] },
        },
        owingCustomers: { $sum: { $cond: ['$isDeleted', 0, 1] } },
      },
    },
  ]);
  return {
    totalDue: roundToPaise(result?.totalDue ?? 0),
    deletedCustomersDue: roundToPaise(result?.deletedCustomersDue ?? 0),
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
