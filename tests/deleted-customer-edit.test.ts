import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  setUpTestApp,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;
let store: StoreClient;
let item: any;

beforeAll(async () => {
  setup = await setUpTestApp();
});

afterAll(async () => {
  await setup.tearDown();
});

beforeEach(async () => {
  store = createStoreClient(setup.app, setup.token);
  item = await store.addItem({ quantity: 1000 });
});

const DELETED_CUSTOMER_MESSAGE =
  "The customer of this bill was deleted. Choose an active customer to raise this bill's total.";

/** Old data: a customer deleted while a bill of 2 × ₹50 still owed ₹100, before the server refused that. */
const addBillOfDeletedCustomer = async () => {
  const customer = await store.addCustomer();
  const created = await store.call(
    'POST',
    '/api/sales',
    store.invoiceBody(customer, [{ item, quantity: 2 }])
  );
  expect(created.status).toBe(201);
  await mongoose.connection.db
    .collection('customers')
    .updateOne(
      { _id: new mongoose.Types.ObjectId(customer._id) },
      { $set: { isActive: false } }
    );
  return { customer, bill: created.body.data };
};

const editLines = (bill: any, customer: any, quantity: number, extra = {}) => {
  const lines = store.invoiceBody(customer, [{ item, quantity }]);
  return store.call('PUT', `/api/sales?id=${bill._id}`, {
    updatedAt: bill.updatedAt,
    items: lines.items,
    totalAmount: lines.totalAmount,
    discount: 0,
    ...extra,
  });
};

describe('editing a bill whose customer is deleted', () => {
  it('refuses an edit that raises the due, and keeps the bill', async () => {
    const { customer, bill } = await addBillOfDeletedCustomer();

    const raised = await editLines(bill, customer, 3);

    expect([raised.status, raised.body.message]).toEqual([
      400,
      DELETED_CUSTOMER_MESSAGE,
    ]);
    expect((await store.getInvoice(bill._id))?.dueAmount).toBe(100);
    expect(await store.getStock(item._id)).toBe(998);
  });

  it('saves an edit that lowers the due', async () => {
    const { customer, bill } = await addBillOfDeletedCustomer();

    const lowered = await editLines(bill, customer, 1);

    expect(lowered.status).toBe(200);
    expect(lowered.body.data.dueAmount).toBe(50);
  });

  it('saves an edit that keeps the due', async () => {
    const { bill } = await addBillOfDeletedCustomer();

    const kept = await store.call('PUT', `/api/sales?id=${bill._id}`, {
      updatedAt: bill.updatedAt,
      notes: 'Delivered',
      discount: 0,
      totalAmount: 100,
    });

    expect(kept.status).toBe(200);
    expect(kept.body.data.notes).toBe('Delivered');
  });

  it('saves an edit that raises the due and moves the bill to an active customer', async () => {
    const { bill } = await addBillOfDeletedCustomer();
    const active = await store.addCustomer();

    const moved = await editLines(bill, active, 3, { customerId: active._id });

    expect(moved.status).toBe(200);
    expect([moved.body.data.customerId, moved.body.data.dueAmount]).toEqual([
      active._id,
      150,
    ]);
  });

  it('saves a payment', async () => {
    const { bill } = await addBillOfDeletedCustomer();

    const paid = await store.call('PATCH', `/api/sales?id=${bill._id}`, {
      amount: 40,
      paymentMethod: 'Cash',
      clientRequestId: new mongoose.Types.ObjectId().toString(),
    });

    expect([paid.status, paid.body.data.dueAmount]).toEqual([200, 60]);
  });
});
