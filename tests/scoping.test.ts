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
let customerA: any;
let customerB: any;
let itemA: any;
let itemB: any;

beforeAll(async () => {
  setup = await setUpTestApp();
  storeA = createStoreClient(setup.app, setup.token);
  storeB = createStoreClient(setup.app, setup.token);
  customerA = await storeA.addCustomer();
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
    const fetched = created.body?.data?._id
      ? await storeA.call(
          'GET',
          `/api/sales?id=${created.body.data._id}&withCustomerDues=true`
        )
      : null;
    console.log(
      `[VX-8a] POST /api/sales in store A with store B's customer: ${created.status} ${created.body?.message}\n` +
        `[VX-8a] reply.customer = ${JSON.stringify(
          created.body?.data?.customer
        )}\n` +
        `[VX-8a] reply.customerDues.stats = ${JSON.stringify(
          created.body?.data?.customerDues?.stats
        )}\n` +
        `[VX-8a] GET withCustomerDues: ${
          fetched?.status
        } customerId = ${JSON.stringify(fetched?.body?.data?.customerId)}`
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
    console.log(
      `[VX-8b] POST /api/sales with an unknown customer id: ${created.status} ${
        created.body?.message
      }; reply.customer = ${JSON.stringify(created.body?.data?.customer)}`
    );
    expect(created.status).not.toBe(201);
  });

  it('a bill in store A with a store B item is refused and the reply carries no store B stock (control)', async () => {
    const created = await storeA.call(
      'POST',
      '/api/sales',
      storeA.invoiceBody(customerA, [{ item: itemB, quantity: 1 }])
    );
    console.log(
      `[VX-8c] ${created.status} ${
        created.body?.message
      }; store B stock = ${await storeB.getStock(itemB._id)}`
    );
    expect(created.status).toBe(409);
    expect(await storeB.getStock(itemB._id)).toBe(98);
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
    console.log(
      `[VX-8d] all=true items in store A: ${
        names.length
      }, has store B item: ${names.includes(itemB._id)}, fields: ${Object.keys(
        all.body.data.items[0]
      ).join(',')}\n` +
        `[VX-8d] recent customers in store A: ${
          recentIds.length
        }, has store B customer: ${recentIds.includes(customerB._id)}\n` +
        `[VX-8d] store B bill read with store A id: ${crossBill.status} ${crossBill.body?.message}\n` +
        `[VX-8d] all=true without storeId: ${noStore.status} ${noStore.body?.message}\n` +
        `[VX-8d] next number without storeId: ${noStoreNext.status} ${noStoreNext.body?.message}`
    );
    expect(names.includes(itemB._id)).toBe(false);
    expect(recentIds.includes(customerB._id)).toBe(false);
    expect(crossBill.status).toBe(404);
    expect(noStore.status).toBe(400);
    expect(noStoreNext.status).toBe(400);
  });
});
