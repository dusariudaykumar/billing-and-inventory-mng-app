import { useSyncExternalStore } from 'react';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { api } from '@/data/api';
import type { InvoiceLine } from '@/data/types';
import { money, toPaise } from '@/format';
import type { Line } from './draft';
import { usualPriceChange } from './draft';

type Dispatch = ThunkDispatch<any, any, UnknownAction>;
type StockChange = {
  itemId: string;
  name: string;
  sold: number;
  after?: number;
};
export type PriceChange = {
  itemId: string;
  name: string;
  from: number;
  to: number;
  state: 'saving' | 'saved' | { error: string };
};
export type AfterSave = {
  stock: StockChange[];
  stockError?: string;
  prices: PriceChange[];
};

// What a saved bill changed in stock, kept outside the screen so the work finishes if the user leaves it.
const results = new Map<string, AfterSave>();
const listeners = new Set<() => void>();

function publish(invoiceId: string, result: AfterSave) {
  results.set(invoiceId, result);
  listeners.forEach((listener) => listener());
}

export function useAfterSave(invoiceId: string) {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => results.get(invoiceId)
  );
}

// The stock list has no get-by-ID, and a name search misses an item renamed since the bill.
export const allItemsQuery = { page: 1, limit: 1000 };

async function findItem(dispatch: Dispatch, itemId: string, name: string) {
  const inventory = await dispatch(
    api.endpoints.inventory.initiate(allItemsQuery, {
      subscribe: false,
      forceRefetch: true,
    })
  ).unwrap();
  const item = inventory.items.find((candidate) => candidate._id === itemId);
  if (item) return item;
  if (inventory.totalResults > inventory.items.length)
    throw new Error(
      `Could not find ${name} because the store has more than ${inventory.items.length} items.`
    );
  throw new Error(`${name} is no longer in stock.`);
}

function soldByItem(items: InvoiceLine[]) {
  const sold = new Map<string, StockChange>();
  for (const line of items) {
    if (line.isCustomService) continue;
    const itemId = String(line.itemId);
    const entry = sold.get(itemId);
    sold.set(itemId, {
      itemId,
      name: line.name,
      sold: (entry?.sold ?? 0) + line.quantity,
    });
  }
  return Array.from(sold.values());
}

export function priceChanges(lines: Line[]) {
  return lines.flatMap((line) => {
    const change = usualPriceChange(line);
    return change && line.kind === 'stock'
      ? [{ itemId: line.itemId, name: line.name, ...change }]
      : [];
  });
}

export type PriceChangeInput = Omit<PriceChange, 'state'>;

export async function applyPrice(
  dispatch: Dispatch,
  change: PriceChangeInput
): Promise<PriceChange['state']> {
  try {
    const item = await findItem(dispatch, change.itemId, change.name);
    if (toPaise(item.sellingPrice) !== change.from) {
      return {
        error: `${change.name} now costs ${money(
          item.sellingPrice
        )} after a change on another device, so its price was not changed.`,
      };
    }
    await dispatch(
      api.endpoints.updateItem.initiate({
        id: item._id,
        updatedAt: item.updatedAt,
        sellingPrice: change.to / 100,
      })
    ).unwrap();
    return 'saved';
  } catch (error) {
    return { error: (error as { message?: string }).message ?? String(error) };
  }
}

export async function runAfterSave(
  dispatch: Dispatch,
  invoiceId: string,
  items: InvoiceLine[],
  changes: Omit<PriceChange, 'state'>[]
) {
  let result: AfterSave = {
    stock: soldByItem(items),
    prices: changes.map((change) => ({ ...change, state: 'saving' })),
  };
  publish(invoiceId, result);
  const prices = await Promise.all(
    changes.map(async (change) => ({
      ...change,
      state: await applyPrice(dispatch, change),
    }))
  );
  result = { ...result, prices };
  publish(invoiceId, result);
  try {
    const stock = await Promise.all(
      result.stock.map(async (change) => ({
        ...change,
        after: (await findItem(dispatch, change.itemId, change.name)).quantity,
      }))
    );
    publish(invoiceId, { ...result, stock });
  } catch (error) {
    publish(invoiceId, {
      ...result,
      stockError: `Could not load the new stock counts: ${
        (error as { message?: string }).message ?? String(error)
      }`,
    });
  }
}

export async function retryPrice(
  dispatch: Dispatch,
  invoiceId: string,
  itemId: string
) {
  const current = results.get(invoiceId);
  const change = current?.prices.find((price) => price.itemId === itemId);
  if (!current || !change) return;
  const update = (state: PriceChange['state']) => {
    const latest = results.get(invoiceId)!;
    publish(invoiceId, {
      ...latest,
      prices: latest.prices.map((price) =>
        price.itemId === itemId ? { ...price, state } : price
      ),
    });
  };
  update('saving');
  update(await applyPrice(dispatch, change));
}
