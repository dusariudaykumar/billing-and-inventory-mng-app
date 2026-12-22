import mongoose, { Document, Model } from 'mongoose';

export interface Inventory {
  name: string;
  sellingPrice: number;
  quantity: number;
  units: string;
  purchasePrice: number;
  storeId: mongoose.Types.ObjectId;
  isActive: boolean;
}

export interface InventoryDoc extends Inventory, Document {
  stockRequestIds?: string[];
}

export type InventoryModel = Model<InventoryDoc>;

/** Sent with the refusal of a second item of the same name, so clients need not match the sentence. */
export const ITEM_NAME_TAKEN_CODE = 'ITEM_NAME_TAKEN';
