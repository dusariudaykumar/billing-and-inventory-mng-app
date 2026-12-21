import escapeRegExp from 'lodash/escapeRegExp';
import {
  ApiRequestError,
  CHANGED_ON_ANOTHER_DEVICE_MESSAGE,
} from '@/lib/api-error';
import {
  fingerprintOf,
  keptEntriesOf,
  matchKeptRequest,
  toKeptRequestId,
} from '@/lib/client-request-id';
import {
  milligramsOf,
  quantityAfterAdding,
  roundToMilligrams,
  toMilligrams,
} from '@/lib/stock-quantity';
import { MAX_QUANTITY, MAX_STOCK_MESSAGE } from '@/lib/bill-limits';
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
  const [items, count] = await Promise.all([
    Inventory.find(filter)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 }),
    Inventory.countDocuments(filter),
  ]);

  return {
    items,
    totalPages: Math.ceil(count / limit),
    totalResults: count,
    currentPage: page,
  };
};

/** Every active item of the store, newest first, so the phone needs one call for its whole stock. */
export const getEveryActiveItem = async (storeId: mongoose.Types.ObjectId) => {
  const items = await Inventory.find({ isActive: true, storeId }).sort({
    createdAt: -1,
  });
  return {
    items,
    totalPages: 1,
    totalResults: items.length,
    currentPage: 1,
  };
};

export const addNewItemToInventory = async (
  storeId: mongoose.Types.ObjectId,
  payload: InventoryInterface
) => {
  const item = await Inventory.create({ ...payload, storeId });
  return item;
};

/** "Bit", "bit " and "BIT" are one item: case, outer spaces and repeated spaces do not count. */
const sameItemName = (name: string) =>
  new RegExp(
    '^\\s*' + name.trim().split(/\s+/).map(escapeRegExp).join('\\s+') + '\\s*$',
    'i'
  );

const nameKey = (name: string) =>
  name.trim().split(/\s+/).join(' ').toLowerCase();

/** True when two names are the same item name by the rule `sameItemName` uses. */
export const isSameItemName = (first: string, second: string) =>
  nameKey(first) === nameKey(second);

/** The store's other item in stock whose name matches `name` apart from case and spaces. */
export const findItemWithSameName = (
  storeId: mongoose.Types.ObjectId,
  name: string,
  exceptId?: mongoose.Types.ObjectId
) =>
  Inventory.findOne({
    storeId,
    isActive: true,
    name: sameItemName(name),
    ...(exceptId && { _id: { $ne: exceptId } }),
  }).select('name');

const EDITABLE_ITEM_FIELDS = [
  'name',
  'sellingPrice',
  'purchasePrice',
  'quantity',
  'units',
] as const;

export const findItemName = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId
) => {
  const item = await Inventory.findOne({ _id: id, storeId }).select('name');
  if (!item) throw new ApiRequestError(404, ITEM_NOT_FOUND_MESSAGE);
  return item.name;
};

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

const KEPT_STOCK_REQUEST_IDS = 50;

const CHANGED_STOCK_REQUEST_MESSAGE =
  'This stock change was already applied with a different amount. Reload the item to see it.';

/** Adds stock, or removes it when addQuantity is below 0, never below 0; a repeated key changes nothing. */
export const addStock = async (
  storeId: mongoose.Types.ObjectId,
  id: mongoose.Types.ObjectId,
  addQuantity: number,
  clientRequestId: string
) => {
  const removeQuantity = -addQuantity;
  const stockAfterChange = {
    $add: [milligramsOf('$quantity'), toMilligrams(addQuantity)],
  };
  // A bill can leave stock below 0, so each side is checked only in its own direction.
  const stockStaysInLimits = {
    $expr:
      addQuantity > 0
        ? { $lte: [stockAfterChange, toMilligrams(MAX_QUANTITY)] }
        : { $gte: [stockAfterChange, 0] },
  };
  const fingerprint = fingerprintOf({ addQuantity });
  const keptRequestIds = {
    $slice: [
      {
        $concatArrays: [
          { $ifNull: ['$stockRequestIds', []] },
          [{ $literal: toKeptRequestId(clientRequestId, fingerprint) }],
        ],
      },
      -KEPT_STOCK_REQUEST_IDS,
    ],
  };
  const item = await Inventory.findOneAndUpdate(
    {
      _id: id,
      storeId,
      isActive: true,
      stockRequestIds: { $nin: keptEntriesOf(clientRequestId) },
      ...stockStaysInLimits,
    },
    [
      {
        $set: {
          quantity: quantityAfterAdding(addQuantity),
          stockRequestIds: keptRequestIds,
        },
      },
    ],
    { new: true }
  );
  if (item) return item;

  const current = await Inventory.findOne({ _id: id, storeId, isActive: true });
  if (!current) throw new ApiRequestError(404, ITEM_NOT_FOUND_MESSAGE);
  const kept = await Inventory.findById(id, { stockRequestIds: 1 }).lean();
  const keptMatch = matchKeptRequest(
    kept?.stockRequestIds,
    clientRequestId,
    fingerprint
  );
  if (keptMatch === 'same') return current;
  if (keptMatch === 'different') {
    throw new ApiRequestError(409, CHANGED_STOCK_REQUEST_MESSAGE);
  }
  if (addQuantity > 0) throw new ApiRequestError(400, MAX_STOCK_MESSAGE);
  throw new ApiRequestError(
    409,
    removeRefusalMessage(current.quantity, current.units, removeQuantity)
  );
};

// Up to 6 decimals, so an old balance finer than a gram, such as 0.0595 KG, shows as saved.
const quantityText = (quantity: number) =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 6 }).format(
    roundToMilligrams(quantity)
  );

// The phone app's unit words (mobile/src/format.ts unitLabel).
const unitWord = (units: string | undefined) => {
  if (!units) return '';
  if (units.toLowerCase() === 'kg') return ' KG';
  if (/^(piece|pcs)$/i.test(units)) return ' pcs';
  return ` ${units}`;
};

const removeRefusalMessage = (
  stock: number,
  units: string | undefined,
  removeQuantity: number
) => {
  const stockLeft = roundToMilligrams(stock);
  if (stockLeft < 0) {
    return `This item is ${quantityText(-stockLeft)}${unitWord(
      units
    )} short. You cannot remove stock from it.`;
  }
  if (stockLeft === 0) {
    return 'This item has no stock. You cannot remove stock from it.';
  }
  return `Only ${quantityText(stockLeft)}${unitWord(
    units
  )} in stock. You cannot remove ${quantityText(removeQuantity)}.`;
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
