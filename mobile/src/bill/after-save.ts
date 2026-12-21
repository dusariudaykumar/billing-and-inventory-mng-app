import { useSyncExternalStore } from 'react';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { api } from '@/data/api';
import type { CreatedInvoice, Item } from '@/data/types';
import { money, toPaise } from '@/format';
import type { Line } from './draft';
import { usualPriceChange } from './draft';

type Dispatch = ThunkDispatch<any, any, UnknownAction>;
export type PriceChange = {
  itemId: string;
  name: string;
  from: number;
  to: number;
  state: 'saving' | 'saved' | { error: string };
};

// The usual prices a saved bill changes, kept outside the screen so the work finishes if the user leaves it.
const results = new Map<string, PriceChange[]>();
const listeners = new Set<() => void>();

function publish(invoiceId: string, result: PriceChange[]) {
  results.set(invoiceId, result);
  listeners.forEach((listener) => listener());
}

export function useSavedPriceChanges(invoiceId: string) {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => results.get(invoiceId)
  );
}

export function loadStock(dispatch: Dispatch) {
  return dispatch(
    api.endpoints.stock.initiate(undefined, {
      subscribe: false,
      forceRefetch: true,
    })
  ).unwrap();
}

function findItem(stock: Item[], itemId: string, name: string) {
  const item = stock.find((candidate) => candidate._id === itemId);
  if (!item) throw new Error(`${name} is no longer in stock.`);
  return item;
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
  change: PriceChangeInput,
  stock: Item[]
): Promise<PriceChange['state']> {
  try {
    const item = findItem(stock, change.itemId, change.name);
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

export async function saveUsualPrices(
  dispatch: Dispatch,
  invoice: CreatedInvoice,
  changes: PriceChangeInput[]
) {
  publish(
    invoice._id,
    changes.map((change) => ({ ...change, state: 'saving' }))
  );
  const prices = await Promise.all(
    changes.map(async (change) => ({
      ...change,
      state: await applyPrice(dispatch, change, invoice.stockAfterSave),
    }))
  );
  publish(invoice._id, prices);
}

export async function retryPrice(
  dispatch: Dispatch,
  invoiceId: string,
  itemId: string
) {
  const change = results
    .get(invoiceId)
    ?.find((price) => price.itemId === itemId);
  if (!change) return;
  const update = (state: PriceChange['state']) =>
    publish(
      invoiceId,
      results
        .get(invoiceId)!
        .map((price) => (price.itemId === itemId ? { ...price, state } : price))
    );
  update('saving');
  try {
    update(await applyPrice(dispatch, change, await loadStock(dispatch)));
  } catch (error) {
    update({
      error: `Could not load the stock: ${
        (error as { message?: string }).message ?? String(error)
      }`,
    });
  }
}
