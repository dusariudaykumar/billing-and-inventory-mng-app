import { ApiRequestError, sendErrorResponse } from '@/lib/api-error';
import {
  CLIENT_REQUEST_ID_MESSAGE,
  isClientRequestId,
} from '@/lib/client-request-id';
import {
  isAboveMaxQuantity,
  isAboveMaxUnitPrice,
  MAX_QUANTITY_MESSAGE,
  MAX_UNIT_PRICE_MESSAGE,
} from '@/lib/bill-limits';
import { textToMongoRegExpStatements } from '@/lib/mongo-funs';
import {
  hasAtMostThreeDecimals,
  isBelowOneGram,
  roundToGrams,
  STOCK_DECIMALS_MESSAGE,
} from '@/lib/stock-quantity';
import { convertStoreIdToObjectId } from '@/lib/store-id-helper';
import {
  Inventory as InventoryInterface,
  ITEM_NAME_TAKEN_CODE,
} from '@/models/inventory/interface';
import {
  addNewItemToInventory,
  addStock,
  deleteInventoryItemById,
  getAllItemsFromInventory,
  findItemWithSameName,
  getEveryActiveItem,
  updateInventoryItem,
} from '@/models/inventory/inventory.service';
import mongoose from 'mongoose';
import { NextApiRequest, NextApiResponse } from 'next';

const checkItemLimits = (item: Partial<InventoryInterface>) => {
  const prices = [item.purchasePrice, item.sellingPrice];
  if (
    prices.some(
      (price) => typeof price === 'number' && isAboveMaxUnitPrice(price)
    )
  ) {
    throw new ApiRequestError(400, MAX_UNIT_PRICE_MESSAGE);
  }
  if (typeof item.quantity === 'number' && isAboveMaxQuantity(item.quantity)) {
    throw new ApiRequestError(400, MAX_QUANTITY_MESSAGE);
  }
};

/**
 * Handles fetching all inventory items with optional search and pagination.
 */
export const getInventoryHandler = async (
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
    if (req.query.all === 'true') {
      const inventory = await getEveryActiveItem(storeObjectId);
      return res.status(200).json({ success: true, data: inventory });
    }

    let baseQuery: object = {};
    const { page = 1, limit = 10, search } = req.query;

    if (typeof search === 'string') {
      const textSearchQuery = textToMongoRegExpStatements('name', search);

      const priceQuery = [];
      const numericSearch = parseFloat(search);

      if (!isNaN(numericSearch)) {
        priceQuery.push({ sellingPrice: numericSearch });
      }

      baseQuery = {
        $or: [...textSearchQuery, ...priceQuery],
      };
    }

    const inventory = await getAllItemsFromInventory(
      storeObjectId,
      baseQuery,
      Number(page),
      Number(limit)
    );
    return res.status(200).json({ success: true, data: inventory });
  } catch (error) {
    return sendErrorResponse(res, error, 'Inventory API Error:');
  }
};

const sendNameTaken = (res: NextApiResponse, existingName: string) =>
  res.status(400).json({
    success: false,
    code: ITEM_NAME_TAKEN_CODE,
    message: `An item named ${existingName} already exists.`,
  });

/**
 * Handles adding a new inventory item.
 */
export const addInventoryItemHandler = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const payload = req.body as InventoryInterface;

    if (
      !payload ||
      typeof payload.name !== 'string' ||
      !payload.name.trim() ||
      !payload.purchasePrice ||
      !payload.sellingPrice ||
      !payload.units
    ) {
      return res
        .status(400)
        .send({ success: false, message: 'Required fields are missing.' });
    }

    const storeId = req.query.storeId as string;
    if (!storeId) {
      return res.status(400).json({
        success: false,
        message: 'Store ID is required',
      });
    }

    checkItemLimits(payload);
    const storeObjectId = convertStoreIdToObjectId(storeId);

    const name = payload.name.trim();
    const sameName = await findItemWithSameName(storeObjectId, name);
    if (sameName) return sendNameTaken(res, sameName.name);

    const item = await addNewItemToInventory(storeObjectId, {
      ...payload,
      name,
    });
    return res.status(201).send({
      success: true,
      data: item,
      message: 'Successfully added new item.',
    });
  } catch (error) {
    return sendErrorResponse(res, error, 'Inventory API Error:');
  }
};

const readItemTarget = (req: NextApiRequest) => {
  const storeId = req.query.storeId as string;
  const { id } = req.query;
  if (!storeId) {
    throw new ApiRequestError(400, 'Store ID is required');
  }
  if (!id || typeof id !== 'string' || !mongoose.isValidObjectId(id)) {
    throw new ApiRequestError(400, 'Invalid ID.');
  }
  return {
    storeObjectId: convertStoreIdToObjectId(storeId),
    itemId: new mongoose.Types.ObjectId(id),
  };
};

/**
 * Handles updating an inventory item by ID. The caller sends the `updatedAt` of the copy it loaded.
 */
export const updateInventoryItemHandler = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const { storeObjectId, itemId } = readItemTarget(req);
    const loadedUpdatedAt = new Date(req.body?.updatedAt);
    if (!req.body?.updatedAt || Number.isNaN(loadedUpdatedAt.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'updatedAt of the loaded item is required.',
      });
    }

    checkItemLimits(req.body);
    const rename = typeof req.body.name === 'string';
    const name = rename ? req.body.name.trim() : undefined;
    if (name) {
      const sameName = await findItemWithSameName(storeObjectId, name, itemId);
      if (sameName) return sendNameTaken(res, sameName.name);
    }
    const updatedItem = await updateInventoryItem(
      storeObjectId,
      itemId,
      rename ? { ...req.body, name } : req.body,
      loadedUpdatedAt
    );
    return res.status(200).json({
      success: true,
      data: updatedItem,
      message: 'Item updated successfully.',
    });
  } catch (error) {
    return sendErrorResponse(res, error, 'Inventory API Error:');
  }
};

export const addStockHandler = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const { storeObjectId, itemId } = readItemTarget(req);
    const { addQuantity, clientRequestId } = req.body ?? {};
    if (!isClientRequestId(clientRequestId)) {
      return res
        .status(400)
        .json({ success: false, message: CLIENT_REQUEST_ID_MESSAGE });
    }
    if (
      typeof addQuantity !== 'number' ||
      !Number.isFinite(addQuantity) ||
      isBelowOneGram(addQuantity)
    ) {
      return res.status(400).json({
        success: false,
        message:
          'addQuantity must be a number other than 0: above 0 adds stock, below 0 removes it.',
      });
    }

    if (isAboveMaxQuantity(addQuantity)) {
      return res
        .status(400)
        .json({ success: false, message: MAX_QUANTITY_MESSAGE });
    }

    if (!hasAtMostThreeDecimals(addQuantity)) {
      return res.status(400).json({
        success: false,
        message: `addQuantity ${STOCK_DECIMALS_MESSAGE}`,
      });
    }

    const item = await addStock(
      storeObjectId,
      itemId,
      roundToGrams(addQuantity),
      clientRequestId
    );
    return res.status(200).json({
      success: true,
      data: item,
      message: addQuantity > 0 ? 'Stock added.' : 'Stock removed.',
    });
  } catch (error) {
    return sendErrorResponse(res, error, 'Inventory API Error:');
  }
};

export const deleteInventoryItemByIdHandler = async (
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

    if (!id || typeof id !== 'string')
      return res.status(400).json({
        success: false,
        message: 'Invaild ID.',
      });
    const storeObjectId = convertStoreIdToObjectId(storeId);
    const objId = new mongoose.Types.ObjectId(id as string);
    await deleteInventoryItemById(storeObjectId, objId);
    return res
      .status(200)
      .json({ success: true, message: 'Item removed successfully.' });
  } catch (error) {
    return sendErrorResponse(res, error, 'Inventory API Error:');
  }
};
