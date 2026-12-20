import {
  ApiRequestError,
  CHANGED_ON_ANOTHER_DEVICE_MESSAGE,
} from '@/lib/api-error';
import { Inventory as InventoryInterface } from '@/models/inventory/interface';
import Inventory from '@/models/inventory/inventory.model';
import pick from 'lodash/pick';
import mongoose from 'mongoose';

const ITEM_NOT_FOUND_MESSAGE = 'Item not found.';

export const getAllItemsFromInventory = async (
  storeId: mongoose.Types.ObjectId,
  query: object,
  page: number,
  limit: number
) => {
  const filter = { isActive: true, storeId, ...query };
  const items = await Inventory.find(filter)
    .limit(limit * 1)
    .skip((page - 1) * limit)
    .sort({ createdAt: -1 });

  const count = await Inventory.countDocuments(filter);

  return {
    items,
    totalPages: Math.ceil(count / limit),
    totalResults: count,
    currentPage: page,
  };
};

export const addNewItemToInventory = async (
  storeId: mongoose.Types.ObjectId,
  payload: InventoryInterface
) => {
  const item = await Inventory.create({ ...payload, storeId });
  return item;
};

export const isInventoryItemExists = async (
  storeId: mongoose.Types.ObjectId,
  itemName: string
) => {
  const isExists = await Inventory.findOne({ storeId, name: itemName });
  return !!isExists;
};

const EDITABLE_ITEM_FIELDS = [
  'name',
  'sellingPrice',
  'purchasePrice',
  'quantity',
  'units',
] as const;

export const updateInventoryItem = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId,
  payload: Partial<InventoryInterface>,
  loadedUpdatedAt: Date
) => {
  const updatedItem = await Inventory.findOneAndUpdate(
    { _id: id, storeId, updatedAt: loadedUpdatedAt },
    { $set: pick(payload, EDITABLE_ITEM_FIELDS) },
    { new: true, runValidators: true }
  );
  if (updatedItem) return updatedItem;

  const exists = await Inventory.exists({ _id: id, storeId });
  if (!exists) throw new ApiRequestError(404, ITEM_NOT_FOUND_MESSAGE);
  throw new ApiRequestError(409, CHANGED_ON_ANOTHER_DEVICE_MESSAGE);
};

/** Adds stock, or removes it when addQuantity is below 0; a removal never takes the stock below 0. */
export const addStock = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId,
  addQuantity: number
) => {
  const removeQuantity = -addQuantity;
  const enoughToRemove =
    removeQuantity > 0 ? { quantity: { $gte: removeQuantity } } : {};
  const item = await Inventory.findOneAndUpdate(
    { _id: id, storeId, isActive: true, ...enoughToRemove },
    { $inc: { quantity: addQuantity } },
    { new: true }
  );
  if (item) return item;

  const current = await Inventory.findOne({ _id: id, storeId, isActive: true });
  if (!current) throw new ApiRequestError(404, ITEM_NOT_FOUND_MESSAGE);
  throw new ApiRequestError(
    409,
    `Only ${current.quantity} in stock. Cannot remove ${removeQuantity}.`
  );
};

export const deleteInventoryItemById = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId
) => {
  try {
    await Inventory.findOneAndUpdate(
      { _id: id, storeId },
      { $set: { isActive: false } }
    );
  } catch (error: any) {
    throw new Error(`Error deleting invoice: ${error?.message}`, {
      cause: error,
    });
  }
};
