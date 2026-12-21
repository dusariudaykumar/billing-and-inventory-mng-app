import { sendErrorResponse } from '@/lib/api-error';
import { convertStoreIdToObjectId } from '@/lib/store-id-helper';
import { NextApiRequest, NextApiResponse } from 'next';
import {
  createPurchase,
  deletePurchase,
  getAllPurchases,
  getPurchaseById,
  updatePurchase,
} from './purchases.service';

/**
 * Handles creating a purchase
 */
export const handleCreatePurchase = async (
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

    const payload = req.body;

    if (
      !payload.supplierId ||
      !payload.items ||
      !payload.amountPaid ||
      !payload.totalCost ||
      !payload.dueAmount
    ) {
      return res
        .status(400)
        .json({ success: false, message: 'Required fields are missing.' });
    }

    const storeObjectId = convertStoreIdToObjectId(storeId);
    const purchase = await createPurchase(storeObjectId, payload);
    return res.status(201).json({ success: true, data: purchase });
  } catch (error) {
    return sendErrorResponse(res, error, 'Purchases API Error:');
  }
};

/**
 * Handles getting all purchases
 */
export const handleGetPurchases = async (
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

    const storeObjectId = convertStoreIdToObjectId(storeId);
    const { page = 1, limit = 10 } = req.query;
    const purchases = await getAllPurchases(
      storeObjectId,
      Number(limit),
      Number(page)
    );
    return res.status(200).json({ success: true, data: purchases });
  } catch (error) {
    return sendErrorResponse(res, error, 'Purchases API Error:');
  }
};

/**
 * Handles getting a purchase by ID
 */
export const handleGetPurchaseById = async (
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

    if (!id)
      return res
        .status(400)
        .json({ success: false, message: 'Purchase ID is required' });

    const storeObjectId = convertStoreIdToObjectId(storeId);
    const purchase = await getPurchaseById(storeObjectId, id as string);
    if (!purchase)
      return res
        .status(404)
        .json({ success: false, message: 'Purchase not found' });

    return res.status(200).json({ success: true, data: purchase });
  } catch (error) {
    return sendErrorResponse(res, error, 'Purchases API Error:');
  }
};

/**
 * Handles updating a purchase
 */
export const handleUpdatePurchase = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const storeId = req.query.storeId as string;
    const { id } = req.query;
    const payload = req.body;

    if (!storeId) {
      return res.status(400).json({
        success: false,
        message: 'Store ID is required',
      });
    }

    if (!id)
      return res
        .status(400)
        .json({ success: false, message: 'Purchase ID is required' });

    const storeObjectId = convertStoreIdToObjectId(storeId);
    const updatedPurchase = await updatePurchase(
      storeObjectId,
      id as string,
      payload
    );
    if (!updatedPurchase)
      return res
        .status(404)
        .json({ success: false, message: 'Purchase not found' });

    return res.status(200).json({ success: true, data: updatedPurchase });
  } catch (error) {
    return sendErrorResponse(res, error, 'Purchases API Error:');
  }
};

/**
 * Handles deleting a purchase
 */
export const handleDeletePurchase = async (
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

    if (!id)
      return res
        .status(400)
        .json({ success: false, message: 'Purchase ID is required' });

    const storeObjectId = convertStoreIdToObjectId(storeId);
    const deletedPurchase = await deletePurchase(storeObjectId, id as string);
    if (!deletedPurchase)
      return res
        .status(404)
        .json({ success: false, message: 'Purchase not found' });

    return res
      .status(200)
      .json({ success: true, message: 'Purchase deleted successfully' });
  } catch (error) {
    return sendErrorResponse(res, error, 'Purchases API Error:');
  }
};
