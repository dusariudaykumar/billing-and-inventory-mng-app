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
      [0, 'five', undefined].map((addQuantity) =>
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
    expect(response.body.message).toBe(
      'Only 8 pcs in stock. You cannot remove 9.'
    );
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

describe('stock in KG', () => {
  it('removes 0.8 then 0.2 KG from 1 KG and leaves exactly 0', async () => {
    const item = await store.addItem({ quantity: 1, units: 'KG' });

    const first = await store.changeStock(item._id, -0.8);
    const second = await store.changeStock(item._id, -0.2);

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(first.body.data.quantity).toBe(0.2);
    expect(await store.getStock(item._id)).toBe(0);
  });

  it('removes the last 0.2 KG of a balance saved before rounding as 0.19999999999999996', async () => {
    const item = await store.addItem({ quantity: 1, units: 'KG' });
    const Inventory = (await import('@/models/inventory/inventory.model'))
      .default;
    await Inventory.updateOne(
      { _id: item._id },
      { $set: { quantity: 0.19999999999999996 } }
    );

    const tooMuch = await store.changeStock(item._id, -0.201);
    const removed = await store.changeStock(item._id, -0.2);

    expect(removed.status).toBe(200);
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.body.message).toBe(
      'Only 0.2 KG in stock. You cannot remove 0.201.'
    );
    expect(await store.getStock(item._id)).toBe(0);
  });

  it('refuses to remove 0.06 KG from an old balance of 0.0595 KG, and keeps it', async () => {
    const item = await store.addItem({ quantity: 1, units: 'KG' });
    const Inventory = (await import('@/models/inventory/inventory.model'))
      .default;
    // What the old $inc left after an old web bill sold 0.9405 KG from 1 KG.
    await Inventory.updateOne(
      { _id: item._id },
      { $set: { quantity: 1 - 0.9405 } }
    );

    const response = await store.changeStock(item._id, -0.06);

    expect(response.status).toBe(409);
    expect(response.body.message).toBe(
      'Only 0.0595 KG in stock. You cannot remove 0.06.'
    );
    expect(await store.getStock(item._id)).toBe(1 - 0.9405);
  });

  it('VF-007 says in a full sentence, with the unit and Indian digit groups, why stock cannot be removed', async () => {
    const Inventory = (await import('@/models/inventory/inventory.model'))
      .default;
    const short = await store.addItem({ quantity: 1, units: 'KG' });
    const large = await store.addItem({ quantity: 1, units: 'KG' });
    const empty = await store.addItem({ quantity: 0 });
    await Inventory.updateOne(
      { _id: short._id },
      { $set: { quantity: -4.245 } }
    );
    await Inventory.updateOne(
      { _id: large._id },
      { $set: { quantity: 12345.5 } }
    );

    const fromShort = await store.changeStock(short._id, -1);
    const fromLarge = await store.changeStock(large._id, -50000);
    const fromEmpty = await store.changeStock(empty._id, -1);

    expect([fromShort.status, fromShort.body.message]).toEqual([
      409,
      'This item is 4.245 KG short. You cannot remove stock from it.',
    ]);
    expect([fromLarge.status, fromLarge.body.message]).toEqual([
      409,
      'Only 12,345.5 KG in stock. You cannot remove 50,000.',
    ]);
    expect([fromEmpty.status, fromEmpty.body.message]).toEqual([
      409,
      'This item has no stock. You cannot remove stock from it.',
    ]);
  });

  it('refuses an amount that rounds to 0 grams like an amount of 0', async () => {
    const item = await store.addItem({ quantity: 1, units: 'KG' });

    const response = await store.changeStock(item._id, 1e-10);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      'addQuantity must be a number other than 0: above 0 adds stock, below 0 removes it.'
    );
    expect(await store.getStock(item._id)).toBe(1);
  });

  it('refuses an amount finer than 1 gram', async () => {
    const item = await store.addItem({ quantity: 1, units: 'KG' });

    const response = await store.changeStock(item._id, -0.0005);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      'addQuantity can have at most 3 decimal places (1 gram in KG).'
    );
    expect(await store.getStock(item._id)).toBe(1);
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

  it('refuses the same key with a different amount, and keeps the first change', async () => {
    const item = await store.addItem({ quantity: 8 });
    await store.changeStock(item._id, 5, 'restock-changed');

    const changed = await store.changeStock(item._id, 6, 'restock-changed');

    expect(changed.status).toBe(409);
    expect(changed.body.message).toBe(
      'This stock change was already applied with a different amount. Reload the item to see it.'
    );
    expect(await store.getStock(item._id)).toBe(13);
  });

  it('replays a key saved before stock changes kept their amount', async () => {
    const item = await store.addItem({ quantity: 8 });
    const Inventory = (await import('@/models/inventory/inventory.model'))
      .default;
    await Inventory.updateOne(
      { _id: item._id },
      { $set: { quantity: 13, stockRequestIds: ['restock-old'] } }
    );

    const repeat = await store.changeStock(item._id, 6, 'restock-old');

    expect(repeat.status).toBe(200);
    expect(await store.getStock(item._id)).toBe(13);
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
    expect(saved?.stockRequestIds?.[0]).toMatch(/^add-6#/);
    expect(saved?.stockRequestIds?.[49]).toMatch(/^add-55#/);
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
    expect(webSave.body.code).toBe('CHANGED_ON_ANOTHER_DEVICE');
    expect(await store.getStock(item._id)).toBe(13);
  });

  it('keeps the stock a sale left when the web then changes only the price', async () => {
    const item = await store.addItem({ quantity: 10, sellingPrice: 50 });
    const customer = await store.addCustomer();
    const sale = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item, quantity: 2 }])
    );
    expect(sale.status).toBe(201);
    const reloaded = (
      await store.call('GET', '/api/inventory')
    ).body.data.items.find((row: any) => row._id === item._id);

    const priceOnly = await store.call('PUT', `/api/inventory?id=${item._id}`, {
      sellingPrice: 60,
      updatedAt: reloaded.updatedAt,
    });

    expect(priceOnly.status).toBe(200);
    expect(priceOnly.body.data.sellingPrice).toBe(60);
    expect(await store.getStock(item._id)).toBe(8);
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

describe('item names', () => {
  it.each([
    ['letter case', 'bit'],
    ['a trailing space', 'Bit '],
    ['a double space', 'Rock  drill bit'],
  ])(
    'refuses a new item that differs from one in stock only by %s',
    async (_, typed) => {
      const existing = typed.includes('drill') ? 'Rock drill bit' : 'Bit';
      await store.addItem({ name: existing });

      const response = await store.call('POST', '/api/inventory', {
        name: typed,
        purchasePrice: 20,
        sellingPrice: 50,
        quantity: 1,
        units: 'Piece',
      });

      expect(response.status).toBe(400);
      expect(response.body.code).toBe('ITEM_NAME_TAKEN');
      expect(response.body.message).toBe(
        `An item named ${existing} already exists.`
      );
    }
  );

  it('saves the name as typed, without outer spaces', async () => {
    const item = await store.addItem({ name: '  Button bit 45 mm ' });

    expect(item.name).toBe('Button bit 45 mm');
  });

  it('refuses to rename an item to the name of another one apart from case and spaces', async () => {
    await store.addItem({ name: 'Shank adaptor' });
    const item = await store.addItem({ name: 'Shank adapter' });

    const response = await store.call('PUT', `/api/inventory?id=${item._id}`, {
      name: ' shank  ADAPTOR',
      updatedAt: item.updatedAt,
    });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('ITEM_NAME_TAKEN');
    expect(response.body.message).toBe(
      'An item named Shank adaptor already exists.'
    );
  });

  it('accepts the name of a deleted item', async () => {
    const deleted = await store.addItem({ name: 'Bit' });
    const deletion = await store.call(
      'DELETE',
      `/api/inventory?id=${deleted._id}`
    );
    expect(deletion.status).toBe(200);

    const item = await store.addItem({ name: 'bit' });

    expect(item.name).toBe('bit');
  });

  it('lets an item keep its own name when only its case changes', async () => {
    const item = await store.addItem({ name: 'Grease gun' });

    const response = await store.call('PUT', `/api/inventory?id=${item._id}`, {
      name: 'Grease Gun ',
      updatedAt: item.updatedAt,
    });

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe('Grease Gun');
  });
});

describe('editing an item whose name is close to another one', () => {
  // The add check used to match exact names only, so a live store can already hold such a pair.
  const addNearDuplicatePair = async () => {
    const original = await store.addItem({ name: 'Foot valve 4 in' });
    const Inventory = (await import('@/models/inventory/inventory.model'))
      .default;
    await Inventory.create({
      ...original,
      _id: undefined,
      name: 'Foot Valve 4 in ',
    });
    return original;
  };

  it('saves a price and stock change when the name is sent unchanged', async () => {
    const item = await addNearDuplicatePair();

    const response = await store.call('PUT', `/api/inventory?id=${item._id}`, {
      name: item.name,
      sellingPrice: 75,
      purchasePrice: item.purchasePrice,
      quantity: 4,
      units: item.units,
      updatedAt: item.updatedAt,
    });

    expect(response.status).toBe(200);
    expect(response.body.data.sellingPrice).toBe(75);
    expect(await store.getStock(item._id)).toBe(4);
  });

  it("still refuses a real rename to the other item's name", async () => {
    const item = await store.addItem({ name: 'Foot valve 3 in' });
    await addNearDuplicatePair();

    const response = await store.call('PUT', `/api/inventory?id=${item._id}`, {
      name: 'foot valve 4 in',
      updatedAt: item.updatedAt,
    });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('ITEM_NAME_TAKEN');
  });
});
