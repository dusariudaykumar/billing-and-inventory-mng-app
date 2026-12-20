import { textToMongoRegExpStatements } from '@/lib/mongo-funs';
import Customer from '@/models/customers/customer.model';
import Inventory from '@/models/inventory/inventory.model';
import { InvoiceStatus, ISales, ISalesDoc } from '@/models/sales/interface';
import Sales from '@/models/sales/sales.modal';
import mongoose from 'mongoose';

interface SalesListOptions {
  search: string | undefined;
  page: number;
  limit: number;
}

const CUSTOMER_SEARCH_FIELDS = [
  'name',
  'contactDetails.phone',
  'contactDetails.email',
];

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
    throw new Error(`Error fetching sales data: ${error?.message}`);
  }
};

const buildSalesListFilter = async (
  storeId: mongoose.Types.ObjectId,
  search: string | undefined
): Promise<mongoose.FilterQuery<ISalesDoc>> => {
  const activeStoreSales = { isActive: true, storeId };
  const customerConditions = CUSTOMER_SEARCH_FIELDS.flatMap((field) =>
    textToMongoRegExpStatements(field, search)
  );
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

/**
 * Create an invoice and update inventory accordingly.
 */
export const createInvoice = async (
  storeId: mongoose.Types.ObjectId,
  payload: ISales
) => {
  try {
    const { customerId, items, ...info } = payload;

    const formattedCustomerId = new mongoose.Types.ObjectId(customerId);
    const formattedItems = items.map(({ itemId, isCustomService, ...rest }) => {
      const itemIdForQuery =
        typeof itemId === 'string'
          ? (itemId as string).startsWith('custom-')
            ? new mongoose.Types.ObjectId()
            : new mongoose.Types.ObjectId(itemId)
          : itemId;
      return {
        itemId: itemIdForQuery,
        isCustomService: isCustomService || false,
        ...rest,
      };
    });

    // Update inventory in bulk (filtered by storeId)
    const bulkUpdates = formattedItems.map((item) => ({
      updateOne: {
        filter: { _id: item.itemId, storeId },
        update: { $inc: { quantity: -item.quantity } },
      },
    }));
    if (bulkUpdates.length > 0) {
      await Inventory.bulkWrite(bulkUpdates);
    }

    // Create the invoice
    const invoice = await Sales.create({
      customerId: formattedCustomerId,
      items: formattedItems,
      ...info,
      storeId,
    });
    return invoice;
  } catch (error: any) {
    throw new Error(`Error creating invoice: ${error?.message}`);
  }
};

/**
 * Updates an invoice by ID.
 */
export const updateInvoiceById = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId,
  payload: Partial<ISales>
) => {
  return await Sales.findOneAndUpdate({ _id: id, storeId }, payload, {
    new: true,
    runValidators: true,
  });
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
    throw new Error(`Error fetching invoice: ${error?.message}`);
  }
};

/**
 * Deletes an invoice by ID.
 */
export const deleteInvoiceById = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId
) => {
  return await Sales.findOneAndUpdate(
    { _id: id, storeId },
    { $set: { isActive: false } }
  );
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
    throw new Error(`Error fetching unpaid invoices: ${error?.message}`);
  }
};
