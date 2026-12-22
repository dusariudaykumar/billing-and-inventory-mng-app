import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  setUpTestApp,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;

beforeAll(async () => {
  setup = await setUpTestApp();
});
afterAll(async () => {
  await setup.tearDown();
});

/** Saved bills as old data holds them: written straight to the database, spaces kept. */
const storeWithSavedNumbers = async (numbers: string[]) => {
  const store = createStoreClient(setup.app, setup.token);
  const Sales = (await import('@/models/sales/sales.modal')).default;
  if (numbers.length > 0) {
    await Sales.insertMany(
      numbers.map((invoiceNumber) => ({
        invoiceNumber,
        customerId: new mongoose.Types.ObjectId(),
        invoiceDate: new Date(),
        items: [],
        customerPaid: 0,
        totalAmount: 10,
        dueAmount: 10,
        storeId: new mongoose.Types.ObjectId(store.storeId),
      }))
    );
  }
  return store;
};

const nextOf = async (store: StoreClient) => {
  const reply = await store.call('GET', '/api/sales/next-invoice-number');
  return reply.status === 200
    ? (reply.body.data.invoiceNumber as string)
    : `${reply.status} ${reply.body?.message}`;
};

describe('VX-9 next bill number', () => {
  it('table of saved numbers and the next number', async () => {
    const cases: [string[], string][] = [
      [[], '1'],
      [['SRD-5'], '1'],
      [[' 0099'], '0100'],
      [['0099 ', '\t0100\n'], '0101'],
      [['0100', '100'], '0101'],
      [['100', '0100'], '0101'],
      [['0099', '100'], '101'],
      [['99', '0100'], '0101'],
      [['0999'], '1000'],
      [['9', '10', '8'], '11'],
      [['SRD-5', '7', 'A12', '12B', '1.5', '-3'], '8'],
      [['00'], '01'],
      [['0009', '10'], '11'],
      [['9007199254740993'], '9007199254740994'],
    ];
    const rows: string[] = [];
    let wrong = 0;
    for (const [saved, expected] of cases) {
      const next = await nextOf(await storeWithSavedNumbers(saved));
      if (next !== expected) wrong++;
      rows.push(
        `${JSON.stringify(saved)} -> ${JSON.stringify(
          next
        )} (intent ${JSON.stringify(expected)})${
          next === expected ? '' : '  <-- differs'
        }`
      );
    }
    console.log('[VX-9a]\n' + rows.join('\n'));
    expect(wrong).toBe(0);
  });

  it('the next number is null when it would be too long, so the user types one', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 100 });
    const first = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item, quantity: 1 }], {
        invoiceNumber: '99999999999999999999',
      })
    );
    const next = await nextOf(store);
    console.log(
      `[VX-9b] bill "99999999999999999999" (20 digits): ${first.status}\n` +
        `[VX-9b] next number: ${JSON.stringify(next)}`
    );
    expect(first.status).toBe(201);
    expect(next).toBeNull();
  });

  it('a phone number typed once as a bill number does not stay the base of every next number', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 100 });
    for (const invoiceNumber of ['0250', '9000000000']) {
      const created = await store.call(
        'POST',
        '/api/sales',
        store.invoiceBody(customer, [{ item, quantity: 1 }], { invoiceNumber })
      );
      expect(created.status).toBe(201);
    }
    console.log(
      `[VX-9c] saved "0250" then "9000000000"; next = ${await nextOf(store)}`
    );
  });

  it('a deleted bill keeps its number, and the next number goes past it', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 100 });
    const ids: string[] = [];
    for (const invoiceNumber of ['0250', '0251']) {
      const created = await store.call(
        'POST',
        '/api/sales',
        store.invoiceBody(customer, [{ item, quantity: 1 }], { invoiceNumber })
      );
      ids.push(created.body.data._id);
    }
    const removed = await store.call('DELETE', `/api/sales?id=${ids[1]}`);
    const next = await nextOf(store);
    const reused = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item, quantity: 1 }], {
        invoiceNumber: next,
      })
    );
    console.log(
      `[VX-9d] saved 0250, 0251; deleted 0251 (${removed.status}); next = ${next}; new bill with it: ${reused.status}`
    );
    expect([next, reused.status]).toEqual(['0252', 201]);
  });
});

describe('VX-10 a used number is refused after an edit that keeps the number', () => {
  it('number re-saved with a no-break space, then used again by a new bill', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 100 });
    const first = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item, quantity: 1 }], {
        invoiceNumber: '0114',
      })
    );
    const edited = await store.call(
      'PUT',
      `/api/sales?id=${first.body.data._id}`,
      { updatedAt: first.body.data.updatedAt, invoiceNumber: '0114\u00a0' }
    );
    const second = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item, quantity: 1 }], {
        invoiceNumber: '0114',
      })
    );
    const next = await nextOf(store);
    console.log(
      `[VX-10] edit to "0114" + no-break space: ${
        edited.status
      }, saved number = ${JSON.stringify(edited.body?.data?.invoiceNumber)}\n` +
        `[VX-10] new bill "0114": ${second.status} ${second.body?.message}\n` +
        `[VX-10] next number after both: ${next}`
    );
    expect(second.status).toBe(409);
  });

  it('a number sent as a JSON number on create and on edit', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 100 });
    const asNumber = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item, quantity: 1 }], {
        invoiceNumber: 114 as any,
      })
    );
    console.log(
      `[VX-10b] new bill with invoiceNumber 114 (a JSON number): ${asNumber.status} ${asNumber.body?.message}`
    );
  });
});
