import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  setUpTestApp,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;
let storeA: StoreClient;
let storeB: StoreClient;
let customerB: any;
let itemA: any;
let itemB: any;

beforeAll(async () => {
  setup = await setUpTestApp();
  storeA = createStoreClient(setup.app, setup.token);
  storeB = createStoreClient(setup.app, setup.token);
  itemA = await storeA.addItem({ quantity: 100 });
  itemB = await storeB.addItem({ quantity: 100 });
  const added = await storeB.call('POST', '/api/customers', {
    customerID: 'B1',
    name: 'Other Store Person',
    companyName: 'Other Store Company',
    contactDetails: { phone: '9111111111' },
  });
  customerB = added.body.data;
  // Store B has its own unpaid bill for its customer.
  const bBill = await storeB.call(
    'POST',
    '/api/sales',
    storeB.invoiceBody(customerB, [{ item: itemB, quantity: 2 }])
  );
  if (bBill.status !== 201) throw new Error('store B bill failed');
});
afterAll(async () => {
  await setup.tearDown();
});

describe('VX-8 store A asks, store B data must not come back', () => {
  it('a bill saved in store A with a store B customer id', async () => {
    const created = await storeA.call(
      'POST',
      '/api/sales',
      storeA.invoiceBody(customerB, [{ item: itemA, quantity: 1 }])
    );
    expect(created.body?.data?.customer ?? null).toBeNull();
    expect(created.status).not.toBe(201);
  });

  it('a bill saved with a customer id that does not exist', async () => {
    const created = await storeA.call(
      'POST',
      '/api/sales',
      storeA.invoiceBody({ _id: new mongoose.Types.ObjectId().toString() }, [
        { item: itemA, quantity: 1 },
      ])
    );
    expect(created.status).not.toBe(201);
  });

  it('inventory all=true, customers recent, next number and bill by id stay in the store (control)', async () => {
    const all = await storeA.call('GET', '/api/inventory?all=true');
    const names = all.body.data.items.map((row: any) => row._id);
    const recent = await storeA.call(
      'GET',
      '/api/customers?withDues=true&filter=recent&limit=100'
    );
    const recentIds = recent.body.data.customers.map((row: any) => row._id);
    const bBills = await storeB.call('GET', '/api/sales?limit=10');
    const bBillId = bBills.body.data.sales[0]._id;
    const crossBill = await storeA.call(
      'GET',
      `/api/sales?id=${bBillId}&withCustomerDues=true`
    );
    const noStore = await setup.app.request('GET', '/api/inventory?all=true', {
      bearerToken: setup.token,
    });
    const noStoreNext = await setup.app.request(
      'GET',
      '/api/sales/next-invoice-number',
      { bearerToken: setup.token }
    );
    expect(names.includes(itemB._id)).toBe(false);
    expect(recentIds.includes(customerB._id)).toBe(false);
    expect(crossBill.status).toBe(404);
    expect(noStore.status).toBe(400);
    expect(noStoreNext.status).toBe(400);
  });
});
