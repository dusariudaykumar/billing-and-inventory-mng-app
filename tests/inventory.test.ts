import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  setUpTestApp,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;
let store: StoreClient;

beforeAll(async () => {
  setup = await setUpTestApp();
});

afterAll(async () => {
  await setup.tearDown();
});

beforeEach(() => {
  store = createStoreClient(setup.app, setup.token);
});

describe('adding stock', () => {
  it('adds 5 twice for a total of 10, also when both arrive together', async () => {
    const item = await store.addItem({ quantity: 8 });

    const results = await Promise.all([
      store.changeStock(item._id, 5),
      store.changeStock(item._id, 5),
    ]);

    expect(results.map((result) => result.status)).toEqual([200, 200]);
    expect(await store.getStock(item._id)).toBe(18);
  });

  it('refuses an amount that is 0 or not a number', async () => {
    const item = await store.addItem({ quantity: 8 });

    const results = await Promise.all(
      [0, '5', undefined].map((addQuantity) =>
        store.changeStock(item._id, addQuantity)
      )
    );

    expect(results.map((result) => result.status)).toEqual([400, 400, 400]);
    expect(await store.getStock(item._id)).toBe(8);
  });

  it('answers 404 for an item of another store', async () => {
    const item = await store.addItem({ quantity: 8 });
    const otherStore = createStoreClient(setup.app, setup.token);

    const response = await otherStore.changeStock(item._id, 5);

    expect(response.status).toBe(404);
    expect(await store.getStock(item._id)).toBe(8);
  });
});

describe('removing stock', () => {
  it('removes stock with a negative amount', async () => {
    const item = await store.addItem({ quantity: 8 });

    const response = await store.changeStock(item._id, -3);

    expect(response.status).toBe(200);
    expect(response.body.data.quantity).toBe(5);
    expect(await store.getStock(item._id)).toBe(5);
  });

  it('refuses to remove more than is in stock', async () => {
    const item = await store.addItem({ quantity: 8 });

    const response = await store.changeStock(item._id, -9);

    expect(response.status).toBe(409);
    expect(response.body.message).toBe('Only 8 in stock. Cannot remove 9.');
    expect(await store.getStock(item._id)).toBe(8);
  });

  it('never goes below zero when two removals arrive together', async () => {
    const item = await store.addItem({ quantity: 8 });

    const results = await Promise.all([
      store.changeStock(item._id, -5),
      store.changeStock(item._id, -5),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(await store.getStock(item._id)).toBe(3);
  });
});

describe('retrying a stock change', () => {
  it('applies the same key once when it is sent twice in a row', async () => {
    const item = await store.addItem({ quantity: 8 });

    const first = await store.changeStock(item._id, 5, 'restock-1');
    const repeat = await store.changeStock(item._id, 5, 'restock-1');

    expect([first.status, repeat.status]).toEqual([200, 200]);
    expect(repeat.body.data.quantity).toBe(13);
    expect(repeat.body.data.stockRequestIds).toBeUndefined();
    expect(await store.getStock(item._id)).toBe(13);
  });

  it('applies the same key once when both arrive together', async () => {
    const item = await store.addItem({ quantity: 8 });

    const results = await Promise.all([
      store.changeStock(item._id, -3, 'remove-1'),
      store.changeStock(item._id, -3, 'remove-1'),
    ]);

    expect(results.map((result) => result.status)).toEqual([200, 200]);
    expect(results.map((result) => result.body.data.quantity)).toEqual([5, 5]);
    expect(await store.getStock(item._id)).toBe(5);
  });

  it('applies a repeated removal once even when the stock is now too low for it', async () => {
    const item = await store.addItem({ quantity: 8 });

    await store.changeStock(item._id, -6, 'remove-6');
    const repeat = await store.changeStock(item._id, -6, 'remove-6');

    expect(repeat.status).toBe(200);
    expect(repeat.body.data.quantity).toBe(2);
    expect(await store.getStock(item._id)).toBe(2);
  });

  it('refuses a change without a key', async () => {
    const item = await store.addItem({ quantity: 8 });

    const response = await store.call(
      'PATCH',
      `/api/inventory?id=${item._id}`,
      { addQuantity: 5 }
    );

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      'clientRequestId must be text of 1 to 100 characters.'
    );
    expect(await store.getStock(item._id)).toBe(8);
  });

  it('keeps only the last 50 keys on the item', async () => {
    const item = await store.addItem({ quantity: 0 });

    for (let change = 1; change <= 55; change += 1) {
      await store.changeStock(item._id, 1, `add-${change}`);
    }

    const Inventory = (await import('@/models/inventory/inventory.model'))
      .default;
    const saved = await Inventory.findById(item._id)
      .select('+stockRequestIds')
      .lean();
    expect(saved?.quantity).toBe(55);
    expect(saved?.stockRequestIds).toHaveLength(50);
    expect(saved?.stockRequestIds?.[0]).toBe('add-6');
    expect(saved?.stockRequestIds?.[49]).toBe('add-55');
  });
});

describe('editing an item', () => {
  it('refuses a save made from a stale copy with 409 and keeps the added stock', async () => {
    const item = await store.addItem({ quantity: 8 });
    const loaded = (await store.call('GET', '/api/inventory')).body.data
      .items[0];

    const restock = await store.changeStock(item._id, 5);
    expect(restock.status).toBe(200);

    const webSave = await store.call('PUT', `/api/inventory?id=${item._id}`, {
      name: 'Renamed bit',
      sellingPrice: loaded.sellingPrice,
      purchasePrice: loaded.purchasePrice,
      quantity: loaded.quantity,
      units: loaded.units,
      updatedAt: loaded.updatedAt,
    });

    expect(webSave.status).toBe(409);
    expect(webSave.body.message).toBe('Changed on another device. Reload.');
    expect(await store.getStock(item._id)).toBe(13);
  });

  it('refuses a save without the loaded updatedAt', async () => {
    const item = await store.addItem({ quantity: 8 });

    const response = await store.call('PUT', `/api/inventory?id=${item._id}`, {
      quantity: 2,
    });

    expect(response.status).toBe(400);
    expect(await store.getStock(item._id)).toBe(8);
  });
});
