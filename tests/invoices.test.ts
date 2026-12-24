import { getBillTotals } from '@/helpers/invoice-amounts';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  failNextCommand,
  setUpTestAppOnOwnServer,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestAppOnOwnServer>>;
let store: StoreClient;
let customer: any;
let item: any;

beforeAll(async () => {
  setup = await setUpTestAppOnOwnServer();
});

afterAll(async () => {
  await setup.tearDown();
});

beforeEach(async () => {
  store = createStoreClient(setup.app, setup.token);
  customer = await store.addCustomer();
  item = await store.addItem({ quantity: 10 });
});

const sellTwo = (overrides: Record<string, unknown> = {}) =>
  store.invoiceBody(customer, [{ item, quantity: 2 }], overrides);

describe('creating an invoice', () => {
  it('changes nothing when a failure happens after the stock step, and a retry saves it once', async () => {
    await failNextCommand('insert');
    const failed = await store.call(
      'POST',
      '/api/sales',
      sellTwo({ clientRequestId: 'phone-1' })
    );
    expect(failed.status).toBe(500);
    expect(await store.getStock(item._id)).toBe(10);
    const list = await store.call('GET', '/api/sales');
    expect(list.body.data.totalResults).toBe(0);

    const retry = await store.call(
      'POST',
      '/api/sales',
      sellTwo({ clientRequestId: 'phone-1' })
    );
    expect(retry.status).toBe(201);
    expect(await store.getStock(item._id)).toBe(8);
  });

  it('saves the same request key once, one after the other', async () => {
    const first = await store.call(
      'POST',
      '/api/sales',
      sellTwo({ clientRequestId: 'phone-2' })
    );
    const repeat = await store.call(
      'POST',
      '/api/sales',
      sellTwo({ clientRequestId: 'phone-2' })
    );

    expect(first.status).toBe(201);
    expect(repeat.status).toBe(200);
    expect(repeat.body.data._id).toBe(first.body.data._id);
    expect(await store.getStock(item._id)).toBe(8);
    const list = await store.call('GET', '/api/sales');
    expect(list.body.data.totalResults).toBe(1);
  });

  it('refuses the same key with changed details, and keeps the first bill', async () => {
    const first = await store.call(
      'POST',
      '/api/sales',
      sellTwo({ clientRequestId: 'phone-changed' })
    );
    const changedBills = [
      store.invoiceBody(customer, [{ item, quantity: 3 }], {
        clientRequestId: 'phone-changed',
      }),
      sellTwo({ clientRequestId: 'phone-changed', invoiceNumber: '102' }),
      sellTwo({ clientRequestId: 'phone-changed', customerPaid: 50 }),
    ];

    const responses = [];
    for (const body of changedBills) {
      responses.push(await store.call('POST', '/api/sales', body));
    }

    expect(first.status).toBe(201);
    for (const response of responses) {
      expect(response.status).toBe(409);
      expect(response.body.message).toBe(
        'This bill was already saved before your change. Open it from Bills to change it.'
      );
    }
    expect(await store.getStock(item._id)).toBe(8);
    const list = await store.call('GET', '/api/sales');
    expect(list.body.data.totalResults).toBe(1);
    expect(list.body.data.sales[0]).toMatchObject({
      invoiceNumber: '101',
      customerPaid: 0,
    });
  });

  it('replays a key saved before bills kept their details', async () => {
    const first = await store.call(
      'POST',
      '/api/sales',
      sellTwo({ clientRequestId: 'phone-old' })
    );
    await mongoose.connection.db
      .collection('sales')
      .updateOne(
        { _id: new mongoose.Types.ObjectId(first.body.data._id) },
        { $unset: { clientRequestFingerprint: '' } }
      );

    const repeat = await store.call(
      'POST',
      '/api/sales',
      sellTwo({ clientRequestId: 'phone-old', invoiceNumber: '102' })
    );

    expect(repeat.status).toBe(200);
    expect(repeat.body.data._id).toBe(first.body.data._id);
    expect(await store.getStock(item._id)).toBe(8);
  });

  it('saves the same request key once when both arrive together', async () => {
    const results = await Promise.all([
      store.call('POST', '/api/sales', sellTwo({ clientRequestId: 'phone-3' })),
      store.call('POST', '/api/sales', sellTwo({ clientRequestId: 'phone-3' })),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([200, 201]);
    expect(results[0].body.data._id).toBe(results[1].body.data._id);
    expect(await store.getStock(item._id)).toBe(8);
  });

  it('saves many web invoices that have no request key', async () => {
    const first = await store.call('POST', '/api/sales', sellTwo());
    const second = await store.call('POST', '/api/sales', sellTwo());

    expect([first.status, second.status]).toEqual([201, 201]);
    expect(first.body.data._id).not.toBe(second.body.data._id);
    expect(await store.getStock(item._id)).toBe(6);
  });
});

describe('editing an invoice', () => {
  it('refuses a save made from a stale copy with 409', async () => {
    const created = await store.call('POST', '/api/sales', sellTwo());
    const invoiceId = created.body.data._id;
    const loaded = (await store.call('GET', `/api/sales?id=${invoiceId}`)).body
      .data;

    const phonePayment = await store.call(
      'PATCH',
      `/api/sales?id=${invoiceId}`,
      { amount: 60, paymentMethod: 'Cash', clientRequestId: 'pay-stale' }
    );
    expect(phonePayment.status).toBe(200);

    const webSave = await store.call('PUT', `/api/sales?id=${invoiceId}`, {
      notes: 'Pick up Tuesday',
      customerPaid: loaded.customerPaid,
      updatedAt: loaded.updatedAt,
    });

    expect(webSave.status).toBe(409);
    expect(webSave.body.message).toBe('Changed on another device. Reload.');
    expect(webSave.body.code).toBe('CHANGED_ON_ANOTHER_DEVICE');
    const stored = await store.getInvoice(invoiceId);
    expect(stored?.customerPaid).toBe(60);
    expect(stored?.notes).toBe('');
  });

  it('moves no stock when the save has no items', async () => {
    const created = await store.call('POST', '/api/sales', sellTwo());
    const invoice = created.body.data;

    const saved = await store.call('PUT', `/api/sales?id=${invoice._id}`, {
      notes: 'Paid at the site',
      updatedAt: invoice.updatedAt,
    });

    expect(saved.status).toBe(200);
    expect(saved.body.data.notes).toBe('Paid at the site');
    expect(await store.getStock(item._id)).toBe(8);
  });

  it('moves stock by the difference when the items change', async () => {
    const created = await store.call('POST', '/api/sales', sellTwo());
    const invoice = created.body.data;

    const saved = await store.call('PUT', `/api/sales?id=${invoice._id}`, {
      items: store.invoiceBody(customer, [{ item, quantity: 3 }]).items,
      totalAmount: 150,
      updatedAt: invoice.updatedAt,
    });

    expect(saved.status).toBe(200);
    expect(saved.body.data.dueAmount).toBe(150);
    expect(await store.getStock(item._id)).toBe(7);
  });

  it('refuses new items without the new total, and changes nothing', async () => {
    const created = await store.call('POST', '/api/sales', sellTwo());
    const invoice = created.body.data;

    const saved = await store.call('PUT', `/api/sales?id=${invoice._id}`, {
      items: store.invoiceBody(customer, [{ item, quantity: 3 }]).items,
      updatedAt: invoice.updatedAt,
    });

    expect(saved.status).toBe(400);
    expect(saved.body.message).toBe(
      'Send the new totalAmount with the new items.'
    );
    expect(await store.getStock(item._id)).toBe(8);
    expect(await store.getInvoice(invoice._id)).toMatchObject({
      totalAmount: 100,
      dueAmount: 100,
    });
  });

  it('refuses to read, edit, pay or delete a deleted bill with 404, and moves no stock', async () => {
    const created = await store.call('POST', '/api/sales', sellTwo());
    const invoice = created.body.data;
    const deleted = await store.call('DELETE', `/api/sales?id=${invoice._id}`);
    expect(deleted.status).toBe(200);
    const stockAfterDelete = await store.getStock(item._id);

    const edit = await store.call('PUT', `/api/sales?id=${invoice._id}`, {
      items: store.invoiceBody(customer, [{ item, quantity: 3 }]).items,
      totalAmount: 150,
      updatedAt: invoice.updatedAt,
    });
    const payment = await store.call('PATCH', `/api/sales?id=${invoice._id}`, {
      amount: 10,
      paymentMethod: 'Cash',
      clientRequestId: 'pay-deleted',
    });
    const secondDelete = await store.call(
      'DELETE',
      `/api/sales?id=${invoice._id}`
    );

    const read = await store.call('GET', `/api/sales?id=${invoice._id}`);

    expect([
      read.status,
      edit.status,
      payment.status,
      secondDelete.status,
    ]).toEqual([404, 404, 404, 404]);
    expect(await store.getStock(item._id)).toBe(stockAfterDelete);
    expect((await store.getInvoice(invoice._id))?.customerPaid).toBe(0);
  });
});

describe('deleting an invoice', () => {
  it('returns the stock once when deleted twice', async () => {
    const created = await store.call('POST', '/api/sales', sellTwo());
    const invoiceId = created.body.data._id;
    expect(await store.getStock(item._id)).toBe(8);

    const first = await store.call('DELETE', `/api/sales?id=${invoiceId}`);
    const second = await store.call('DELETE', `/api/sales?id=${invoiceId}`);

    expect([first.status, second.status]).toEqual([200, 404]);
    expect(await store.getStock(item._id)).toBe(10);
  });

  it('returns the stock once when two deletes arrive together', async () => {
    const created = await store.call('POST', '/api/sales', sellTwo());
    const invoiceId = created.body.data._id;

    const results = await Promise.all([
      store.call('DELETE', `/api/sales?id=${invoiceId}`),
      store.call('DELETE', `/api/sales?id=${invoiceId}`),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([200, 404]);
    expect(await store.getStock(item._id)).toBe(10);
  });

  it('does not return stock for a custom service line', async () => {
    const service = {
      itemId: 'custom-1',
      name: 'Drilling labour',
      quantity: 1,
      sellingPrice: 500,
      amount: 500,
      discount: 0,
      units: 'Piece',
      isCustomService: true,
    };
    const body = sellTwo();
    const created = await store.call('POST', '/api/sales', {
      ...body,
      items: [...body.items, service],
      totalAmount: body.totalAmount + 500,
    });
    expect(created.status).toBe(201);

    const deleted = await store.call(
      'DELETE',
      `/api/sales?id=${created.body.data._id}`
    );

    expect(deleted.status).toBe(200);
    expect(await store.getStock(item._id)).toBe(10);
  });
});

describe('lines that cannot move stock', () => {
  const billCount = async () =>
    (await store.call('GET', '/api/sales')).body.data.totalResults;

  const sellLines = (lines: Record<string, unknown>[]) => {
    const body = sellTwo();
    return { ...body, items: [...body.items, ...lines], totalAmount: 200 };
  };

  it('refuses a stock line without an item or with a quantity of 0 or less, and saves nothing', async () => {
    const [line] = sellTwo().items;
    const { itemId: _itemId, ...lineWithoutItem } = line;

    const results = await Promise.all(
      [
        lineWithoutItem,
        { ...line, quantity: 0 },
        { ...line, quantity: -1 },
      ].map((badLine) => store.call('POST', '/api/sales', sellLines([badLine])))
    );

    expect(results.map((result) => result.status)).toEqual([400, 400, 400]);
    expect(results[0].body.message).toBe(
      `${item.name} needs an item from stock and a quantity above 0.`
    );
    expect(await store.getStock(item._id)).toBe(10);
    expect(await billCount()).toBe(0);
  });

  it('refuses an item of another store, and saves nothing', async () => {
    const otherStore = createStoreClient(setup.app, setup.token);
    const otherItem = await otherStore.addItem({ quantity: 10 });
    const otherLines = store.invoiceBody(customer, [
      { item: otherItem, quantity: 2 },
    ]).items;

    const response = await store.call(
      'POST',
      '/api/sales',
      sellLines(otherLines)
    );

    expect(response.status).toBe(409);
    expect(response.body.message).toBe(
      `${otherItem.name} was removed from stock. Reload.`
    );
    expect(response.body.code).toBe('ITEM_REMOVED_FROM_STOCK');
    expect(await store.getStock(item._id)).toBe(10);
    expect(await otherStore.getStock(otherItem._id)).toBe(10);
    expect(await billCount()).toBe(0);
  });

  it('refuses an item that was removed, and saves nothing', async () => {
    const removed = await store.addItem({ quantity: 10 });
    const removal = await store.call(
      'DELETE',
      `/api/inventory?id=${removed._id}`
    );
    expect(removal.status).toBe(200);

    const response = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item: removed, quantity: 2 }])
    );

    expect(response.status).toBe(409);
    expect(response.body.message).toBe(
      `${removed.name} was removed from stock. Reload.`
    );
    expect(response.body.code).toBe('ITEM_REMOVED_FROM_STOCK');
    expect(await store.getStock(removed._id)).toBe(10);
    expect(await billCount()).toBe(0);
  });

  it('still sells more than is in stock', async () => {
    const response = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item, quantity: 12 }])
    );

    expect(response.status).toBe(201);
    expect(await store.getStock(item._id)).toBe(-2);
  });

  it('refuses an edit to an item of another store, and changes nothing', async () => {
    const created = await store.call('POST', '/api/sales', sellTwo());
    const invoice = created.body.data;
    const otherStore = createStoreClient(setup.app, setup.token);
    const otherItem = await otherStore.addItem({ quantity: 10 });

    const saved = await store.call('PUT', `/api/sales?id=${invoice._id}`, {
      items: store.invoiceBody(customer, [{ item: otherItem, quantity: 2 }])
        .items,
      totalAmount: 100,
      updatedAt: invoice.updatedAt,
    });

    expect(saved.status).toBe(409);
    expect(await store.getStock(item._id)).toBe(8);
    expect(await otherStore.getStock(otherItem._id)).toBe(10);
    expect(
      (await store.getInvoice(invoice._id))?.items[0].itemId.toString()
    ).toBe(item._id);
  });
});

describe('old bills with an item that was later removed from stock', () => {
  const sellTwoThenRemoveItem = async () => {
    const other = await store.addItem({ quantity: 10 });
    const created = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [
        { item, quantity: 2 },
        { item: other, quantity: 3 },
      ])
    );
    expect(created.status).toBe(201);
    const removal = await store.call('DELETE', `/api/inventory?id=${item._id}`);
    expect(removal.status).toBe(200);
    return { invoice: created.body.data, other };
  };

  it("deletes the bill and puts the removed item's quantity back", async () => {
    const { invoice, other } = await sellTwoThenRemoveItem();

    const deleted = await store.call('DELETE', `/api/sales?id=${invoice._id}`);

    expect(deleted.status).toBe(200);
    expect((await store.getInvoice(invoice._id))?.isActive).toBe(false);
    expect(await store.getStock(item._id)).toBe(10);
    expect(await store.getStock(other._id)).toBe(10);
  });

  it("saves an edit that drops the removed item's line, and returns its stock", async () => {
    const { invoice, other } = await sellTwoThenRemoveItem();

    const saved = await store.call('PUT', `/api/sales?id=${invoice._id}`, {
      items: store.invoiceBody(customer, [{ item: other, quantity: 3 }]).items,
      totalAmount: 150,
      updatedAt: invoice.updatedAt,
    });

    expect(saved.status).toBe(200);
    expect(saved.body.data.items).toHaveLength(1);
    expect(await store.getStock(item._id)).toBe(10);
    expect(await store.getStock(other._id)).toBe(7);
  });

  it("saves an edit that keeps the removed item's line as it was", async () => {
    const { invoice, other } = await sellTwoThenRemoveItem();

    const saved = await store.call('PUT', `/api/sales?id=${invoice._id}`, {
      items: store.invoiceBody(customer, [
        { item, quantity: 2 },
        { item: other, quantity: 4 },
      ]).items,
      totalAmount: 300,
      updatedAt: invoice.updatedAt,
    });

    expect(saved.status).toBe(200);
    expect(await store.getStock(item._id)).toBe(8);
    expect(await store.getStock(other._id)).toBe(6);
  });

  it('refuses to sell more of the removed item on an edit, and changes nothing', async () => {
    const { invoice, other } = await sellTwoThenRemoveItem();

    const saved = await store.call('PUT', `/api/sales?id=${invoice._id}`, {
      items: store.invoiceBody(customer, [
        { item, quantity: 5 },
        { item: other, quantity: 3 },
      ]).items,
      totalAmount: 400,
      updatedAt: invoice.updatedAt,
    });

    expect(saved.status).toBe(409);
    expect(saved.body.message).toBe(
      `${item.name} was removed from stock. Reload.`
    );
    expect(saved.body.code).toBe('ITEM_REMOVED_FROM_STOCK');
    expect(await store.getStock(item._id)).toBe(8);
    expect((await store.getInvoice(invoice._id))?.totalAmount).toBe(250);
  });

  it('refuses to delete a bill whose item belongs to another store, and keeps the bill', async () => {
    const created = await store.call('POST', '/api/sales', sellTwo());
    const invoiceId = created.body.data._id;
    const Inventory = (await import('@/models/inventory/inventory.model'))
      .default;
    await Inventory.updateOne(
      { _id: item._id },
      { $set: { storeId: new mongoose.Types.ObjectId() } }
    );

    const deleted = await store.call('DELETE', `/api/sales?id=${invoiceId}`);

    expect(deleted.status).toBe(409);
    expect(deleted.body.message).toBe(
      `${item.name} is not an item of this store.`
    );
    expect((await store.getInvoice(invoiceId))?.isActive).toBe(true);
    expect(await store.getStock(item._id)).toBe(8);
  });

  it('refuses to add a removed item to another bill', async () => {
    const { other } = await sellTwoThenRemoveItem();
    const created = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item: other, quantity: 1 }])
    );
    expect(created.status).toBe(201);
    const invoice = created.body.data;

    const saved = await store.call('PUT', `/api/sales?id=${invoice._id}`, {
      items: [
        ...invoice.items,
        ...store.invoiceBody(customer, [{ item, quantity: 1 }]).items,
      ],
      totalAmount: 100,
      updatedAt: invoice.updatedAt,
    });

    expect(saved.status).toBe(409);
    expect(saved.body.message).toBe(
      `${item.name} was removed from stock. Reload.`
    );
    expect(saved.body.code).toBe('ITEM_REMOVED_FROM_STOCK');
    expect(await store.getStock(item._id)).toBe(8);
    expect(await store.getStock(other._id)).toBe(6);
  });
});

describe('bills sold in KG', () => {
  it('takes 0.3 KG on a bill and puts back exactly the same on delete', async () => {
    const kgItem = await store.addItem({ quantity: 1.2, units: 'KG' });
    const created = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item: kgItem, quantity: 0.3 }])
    );
    expect(created.status).toBe(201);
    expect(await store.getStock(kgItem._id)).toBe(0.9);

    const deleted = await store.call(
      'DELETE',
      `/api/sales?id=${created.body.data._id}`
    );

    expect(deleted.status).toBe(200);
    expect(await store.getStock(kgItem._id)).toBe(1.2);
  });

  it('puts back exactly what a bill saved before rounding took, on delete', async () => {
    const Sales = (await import('@/models/sales/sales.modal')).default;
    const Inventory = (await import('@/models/inventory/inventory.model'))
      .default;
    const sellOldLine = async (
      start: number,
      oldQuantity: number,
      oldBalance: number
    ) => {
      const kgItem = await store.addItem({ quantity: start, units: 'KG' });
      const created = await store.call(
        'POST',
        '/api/sales',
        store.invoiceBody(customer, [{ item: kgItem, quantity: 0.3 }])
      );
      expect(created.status).toBe(201);
      await Sales.updateOne(
        { _id: created.body.data._id },
        { $set: { 'items.0.quantity': oldQuantity } }
      );
      await Inventory.updateOne(
        { _id: kgItem._id },
        { $set: { quantity: oldBalance } }
      );
      return { kgItem, invoiceId: created.body.data._id };
    };
    const bills = [
      await sellOldLine(1.001, 0.3005, 0.7004999999999999),
      await sellOldLine(1, 0.0005, 0.9995),
    ];

    for (const { invoiceId } of bills) {
      const deleted = await store.call('DELETE', `/api/sales?id=${invoiceId}`);
      expect(deleted.status).toBe(200);
    }

    expect(await store.getStock(bills[0].kgItem._id)).toBe(1.001);
    expect(await store.getStock(bills[1].kgItem._id)).toBe(1);
  });

  it('keeps the half grams of two old bills through their edits and deletes', async () => {
    const Sales = (await import('@/models/sales/sales.modal')).default;
    const Inventory = (await import('@/models/inventory/inventory.model'))
      .default;
    const kgItem = await store.addItem({ quantity: 1.001, units: 'KG' });
    const invoiceIds: string[] = [];
    for (let bill = 0; bill < 2; bill += 1) {
      const created = await store.call(
        'POST',
        '/api/sales',
        store.invoiceBody(customer, [{ item: kgItem, quantity: 0.3 }])
      );
      expect(created.status).toBe(201);
      invoiceIds.push(created.body.data._id);
    }
    // Two old web bills of 0.3005 KG each, as the old $inc left them.
    await Sales.updateMany(
      { _id: { $in: invoiceIds } },
      { $set: { 'items.0.quantity': 0.3005 } }
    );
    await Inventory.updateOne(
      { _id: kgItem._id },
      { $set: { quantity: 1.001 - 0.3005 - 0.3005 } }
    );

    for (const invoiceId of invoiceIds) {
      const invoice = (await store.call('GET', `/api/sales?id=${invoiceId}`))
        .body.data;
      const edited = await store.call('PUT', `/api/sales?id=${invoiceId}`, {
        items: store.invoiceBody(customer, [{ item: kgItem, quantity: 0.3 }])
          .items,
        totalAmount: 15,
        updatedAt: invoice.updatedAt,
      });
      expect(edited.status).toBe(200);
    }
    const afterEdits = await store.getStock(kgItem._id);

    for (const invoiceId of invoiceIds) {
      const deleted = await store.call('DELETE', `/api/sales?id=${invoiceId}`);
      expect(deleted.status).toBe(200);
    }

    expect(afterEdits).toBe(0.401);
    expect(await store.getStock(kgItem._id)).toBe(1.001);
  });

  it('saves an old bill whose 4-decimal KG line is unchanged, and checks only a new or changed quantity', async () => {
    const Sales = (await import('@/models/sales/sales.modal')).default;
    const Inventory = (await import('@/models/inventory/inventory.model'))
      .default;
    const kgItem = await store.addItem({ quantity: 1.001, units: 'KG' });
    const created = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item: kgItem, quantity: 0.3 }])
    );
    expect(created.status).toBe(201);
    const invoiceId = created.body.data._id;
    // An old web bill of 0.3005 KG, saved before quantities were limited to grams.
    await Sales.updateOne(
      { _id: invoiceId },
      { $set: { 'items.0.quantity': 0.3005 } }
    );
    await Inventory.updateOne(
      { _id: kgItem._id },
      { $set: { quantity: 1.001 - 0.3005 } }
    );
    // As the phone does: the saved line goes back as it was loaded, and a new or changed line is priced by the line rule.
    const saveLines = async (
      newQuantities: number[],
      {
        keepSavedLine = false,
        notes,
      }: { keepSavedLine?: boolean; notes?: string } = {}
    ) => {
      const invoice = (await store.call('GET', `/api/sales?id=${invoiceId}`))
        .body.data;
      const items = [
        ...(keepSavedLine ? invoice.items : []),
        ...store.invoiceBody(
          customer,
          newQuantities.map((quantity) => ({ item: kgItem, quantity }))
        ).items,
      ];
      return store.call('PUT', `/api/sales?id=${invoiceId}`, {
        items,
        totalAmount: getBillTotals(
          items.map((line: { amount: number }) => line.amount),
          0
        ).afterDiscountTotalAmount,
        notes,
        updatedAt: invoice.updatedAt,
      });
    };

    const unchanged = await saveLines([], {
      keepSavedLine: true,
      notes: 'Vehicle number fixed',
    });
    expect(unchanged.status).toBe(200);
    expect(unchanged.body.data.notes).toBe('Vehicle number fixed');
    expect(await store.getStock(kgItem._id)).toBe(1.001 - 0.3005);

    const addedLine = await saveLines([0.3005], { keepSavedLine: true });
    expect(addedLine.status).toBe(400);
    expect(addedLine.body.message).toBe(
      `The quantity of ${kgItem.name} can have at most 3 decimal places (1 gram in KG).`
    );
    expect(await store.getStock(kgItem._id)).toBe(1.001 - 0.3005);

    const changed = await saveLines([0.301]);
    expect(changed.status).toBe(200);
    expect(await store.getStock(kgItem._id)).toBe(0.7);
  });

  it('refuses a bill line that rounds to 0 grams like a quantity of 0', async () => {
    const kgItem = await store.addItem({ quantity: 1, units: 'KG' });

    const response = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item: kgItem, quantity: 1e-10 }])
    );

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      `${kgItem.name} needs an item from stock and a quantity above 0.`
    );
    expect(await store.getStock(kgItem._id)).toBe(1);
  });

  it('refuses a bill line finer than 1 gram, and saves nothing', async () => {
    const kgItem = await store.addItem({ quantity: 1, units: 'KG' });

    const response = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item: kgItem, quantity: 0.0005 }])
    );

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      `The quantity of ${kgItem.name} can have at most 3 decimal places (1 gram in KG).`
    );
    expect(await store.getStock(kgItem._id)).toBe(1);
  });
});

describe('stock edits and saved invoices', () => {
  it('leaves old invoices unchanged when the item is renamed, repriced or restocked', async () => {
    const created = await store.call('POST', '/api/sales', sellTwo());
    const invoiceId = created.body.data._id;
    const current = (await store.call('GET', '/api/inventory')).body.data
      .items[0];

    const rename = await store.call('PUT', `/api/inventory?id=${item._id}`, {
      name: 'Renamed bit',
      sellingPrice: 75,
      purchasePrice: 30,
      quantity: current.quantity,
      units: 'Piece',
      updatedAt: current.updatedAt,
    });
    const restock = await store.changeStock(item._id, 5);
    expect([rename.status, restock.status]).toEqual([200, 200]);

    const invoice = (await store.call('GET', `/api/sales?id=${invoiceId}`)).body
      .data;
    expect(invoice.items[0]).toMatchObject({
      name: item.name,
      sellingPrice: 50,
      quantity: 2,
      amount: 100,
    });
    expect(invoice.totalAmount).toBe(100);
  });
});
