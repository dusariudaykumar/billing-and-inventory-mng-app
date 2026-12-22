import { ApiRequestError, sendErrorResponse } from '@/lib/api-error';
import {
  CLIENT_REQUEST_ID_MESSAGE,
  isClientRequestId,
} from '@/lib/client-request-id';
import { parseOptionalRequestNumber } from '@/lib/request-numbers';
import { convertStoreIdToObjectId } from '@/lib/store-id-helper';
import { PaymentMethods } from '@/models/sales/interface';
import { isNonNegativeAmount, toPaise } from '@/models/sales/invoice-money';
import mongoose from 'mongoose';
import { NextApiRequest, NextApiResponse } from 'next';
import * as salesService from './sales.service';

/**
 * Handles fetching sales data with pagination and search.
 */
export const handleGetSales = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const storeId = req.query.storeId as string;
    if (!storeId) {
      return res.status(400).json({
        success: false,
        message: 'Store ID is required',
      });
    }

    const { page = 1, limit = 10, search, sort } = req.query;
    if (sort !== undefined && sort !== 'invoiceDate') {
      return res.status(400).json({
        success: false,
        message:
          'sort must be invoiceDate, or left out for the newest bills first.',
      });
    }

    const storeObjectId = convertStoreIdToObjectId(storeId);
    const salesData = await salesService.getAllSales(storeObjectId, {
      search: typeof search === 'string' ? search : undefined,
      page: Number(page),
      limit: Number(limit),
      sort: sort ?? 'createdAt',
    });
    return res.status(200).json({ success: true, data: salesData });
  } catch (error) {
    return sendErrorResponse(res, error, 'Sales API Error:');
  }
};

/**
 * Handles fetching a specific invoice by ID.
 */
export const handleGetInvoice = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const storeId = req.query.storeId as string;
    const { id } = req.query;

    if (!storeId) {
      return res.status(400).json({
        success: false,
        message: 'Store ID is required',
      });
    }

    if (!id || typeof id !== 'string') {
      return res
        .status(400)
        .json({ success: false, message: 'Invalid ID provided.' });
    }

    const storeObjectId = convertStoreIdToObjectId(storeId);
    const objId = new mongoose.Types.ObjectId(id);
    const sales =
      req.query.withCustomerDues === 'true'
        ? await salesService.getInvoiceWithCustomerDues(storeObjectId, objId)
        : await salesService.getSalesById(storeObjectId, objId);

    if (!sales) {
      return res
        .status(404)
        .json({ success: false, message: 'Invoice not found.' });
    }

    return res.status(200).json({ success: true, data: sales });
  } catch (error) {
    return sendErrorResponse(res, error, 'Sales API Error:');
  }
};

/**
 * Handles creating an invoice.
 */
export const handleCreateInvoice = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const storeId = req.query.storeId as string;
    if (!storeId) {
      return res.status(400).json({
        success: false,
        message: 'Store ID is required',
      });
    }

    const payload = req.body as salesService.CreateInvoiceInput;
    if (!payload || !payload.items?.length || !payload.customerId) {
      return res
        .status(400)
        .json({ success: false, message: 'Required fields are missing.' });
    }
    if (
      payload.clientRequestId !== undefined &&
      !isClientRequestId(payload.clientRequestId)
    ) {
      return res
        .status(400)
        .json({ success: false, message: CLIENT_REQUEST_ID_MESSAGE });
    }

    const storeObjectId = convertStoreIdToObjectId(storeId);
    const { invoice, extras, isRepeat } = await salesService.createInvoice(
      storeObjectId,
      salesService.toCheckedBillNumbers(payload)
    );
    return res.status(isRepeat ? 200 : 201).json({
      success: true,
      data: { ...invoice.toJSON(), ...extras },
      message: isRepeat
        ? 'Invoice already saved.'
        : 'Invoice created successfully.',
    });
  } catch (error) {
    return sendErrorResponse(res, error, 'Error while creating invoice');
  }
};

const readInvoiceTarget = (req: NextApiRequest) => {
  const storeId = req.query.storeId as string;
  const { id } = req.query;
  if (!storeId) {
    throw new ApiRequestError(400, 'Store ID is required');
  }
  if (!id || typeof id !== 'string' || !mongoose.isValidObjectId(id)) {
    throw new ApiRequestError(400, 'Invalid ID provided.');
  }
  return {
    storeObjectId: convertStoreIdToObjectId(storeId),
    invoiceId: new mongoose.Types.ObjectId(id),
  };
};

/**
 * Handles updating an invoice. The caller sends the `updatedAt` of the copy it loaded.
 */
export const handleUpdateInvoice = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const { storeObjectId, invoiceId } = readInvoiceTarget(req);
    const loadedUpdatedAt = new Date(req.body?.updatedAt);
    if (!req.body?.updatedAt || Number.isNaN(loadedUpdatedAt.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'updatedAt of the loaded invoice is required.',
      });
    }
    if (req.body.items !== undefined && req.body.totalAmount === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Send the new totalAmount with the new items.',
      });
    }
    if (req.body.discount !== undefined && req.body.totalAmount === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Send the new totalAmount with the new discount.',
      });
    }
    if (
      req.body.clientRequestId !== undefined &&
      !isClientRequestId(req.body.clientRequestId)
    ) {
      return res
        .status(400)
        .json({ success: false, message: CLIENT_REQUEST_ID_MESSAGE });
    }

    const { invoice, isRepeat } = await salesService.updateInvoice(
      storeObjectId,
      invoiceId,
      {
        ...salesService.toCheckedBillNumbers(req.body),
        updatedAt: loadedUpdatedAt,
      }
    );
    return res.status(200).json({
      success: true,
      data: invoice,
      message: isRepeat
        ? 'Changes already saved.'
        : 'Invoice updated successfully.',
    });
  } catch (error) {
    return sendErrorResponse(res, error, 'Error while updating invoice');
  }
};

export const handleAddPayment = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const { storeObjectId, invoiceId } = readInvoiceTarget(req);
    const { paymentMethod, clientRequestId } = req.body ?? {};
    const amount = parseOptionalRequestNumber(req.body?.amount, 'amount');
    if (!isClientRequestId(clientRequestId)) {
      return res
        .status(400)
        .json({ success: false, message: CLIENT_REQUEST_ID_MESSAGE });
    }
    if (!isNonNegativeAmount(amount) || toPaise(amount) < 1) {
      return res.status(400).json({
        success: false,
        message: 'The amount must be a number above 0.',
      });
    }
    if (!Object.values(PaymentMethods).includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: `The payment method must be one of: ${Object.values(
          PaymentMethods
        ).join(', ')}.`,
      });
    }

    const invoice = await salesService.addPayment(
      storeObjectId,
      invoiceId,
      amount,
      paymentMethod,
      clientRequestId
    );
    return res.status(200).json({
      success: true,
      data: invoice,
      message: 'Payment added.',
    });
  } catch (error) {
    return sendErrorResponse(res, error, 'Error while adding payment');
  }
};

export const handleDeleteInvoiceById = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const { storeObjectId, invoiceId } = readInvoiceTarget(req);
    await salesService.deleteInvoice(storeObjectId, invoiceId);
    return res
      .status(200)
      .json({ success: true, message: 'Invoice deleted successfully.' });
  } catch (error) {
    return sendErrorResponse(res, error, 'Error while deleting invoice');
  }
};

export const handleGetNextInvoiceNumber = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const storeId = req.query.storeId as string;
    if (!storeId) {
      throw new ApiRequestError(400, 'Store ID is required');
    }
    const invoiceNumber = await salesService.getNextInvoiceNumber(
      convertStoreIdToObjectId(storeId)
    );
    return res.status(200).json({ success: true, data: { invoiceNumber } });
  } catch (error) {
    return sendErrorResponse(
      res,
      error,
      'Error while finding the next bill number'
    );
  }
};
