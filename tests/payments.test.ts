import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  setUpTestApp,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;
let store: StoreClient;
let customer: any;

beforeAll(async () => {
  setup = await setUpTestApp();
});

afterAll(async () => {
  await setup.tearDown();
});

beforeEach(async () => {
  store = createStoreClient(setup.app, setup.token);
  customer = await store.addCustomer();
});

const createInvoiceFor = async (sellingPrice: number) => {
  const item = await store.addItem({ sellingPrice });
  const created = await store.call(
    'POST',
    '/api/sales',
    store.invoiceBody(customer, [{ item, quantity: 1 }])
  );
  expect(created.status).toBe(201);
  return created.body.data;
};

const pay = (
  invoiceId: string,
  amount: number,
  clientRequestId = new mongoose.Types.ObjectId().toString()
) =>
  store.call('PATCH', `/api/sales?id=${invoiceId}`, {
    amount,
    paymentMethod: 'UPI',
    clientRequestId,
  });

describe('adding a payment', () => {
  it('accepts only one of two parallel payments that together pass the due', async () => {
    const invoice = await createInvoiceFor(100);

    const results = await Promise.all([
      pay(invoice._id, 60),
      pay(invoice._id, 60),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([200, 400]);
    const stored = await store.getInvoice(invoice._id);
    expect(stored).toMatchObject({
      customerPaid: 60,
      dueAmount: 40,
      status: 'Partially Paid',
    });
  });

  it('settles 100.10 exactly with 33.40 then 66.70', async () => {
    const invoice = await createInvoiceFor(100.1);

    const first = await pay(invoice._id, 33.4);
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({
      customerPaid: 33.4,
      dueAmount: 66.7,
      status: 'Partially Paid',
    });

    const second = await pay(invoice._id, first.body.data.dueAmount);
    expect(second.status).toBe(200);
    expect(second.body.data).toMatchObject({
      customerPaid: 100.1,
      dueAmount: 0,
      status: 'Paid',
      paymentMethod: 'UPI',
    });
  });

  it('refuses a payment above the due and keeps the invoice as it was', async () => {
    const invoice = await createInvoiceFor(100);

    const refused = await pay(invoice._id, 100.01);

    expect(refused.status).toBe(400);
    expect(await store.getInvoice(invoice._id)).toMatchObject({
      customerPaid: 0,
      dueAmount: 100,
      status: 'Unpaid',
    });
  });

  it('refuses an amount that is not a positive number', async () => {
    const invoice = await createInvoiceFor(100);

    const results = await Promise.all([
      pay(invoice._id, 0),
      pay(invoice._id, -5),
      store.call('PATCH', `/api/sales?id=${invoice._id}`, {
        amount: 'ten',
        paymentMethod: 'Cash',
        clientRequestId: 'pay-text-amount',
      }),
      store.call('PATCH', `/api/sales?id=${invoice._id}`, {
        amount: 10,
        paymentMethod: 'Cheque',
        clientRequestId: 'pay-cheque',
      }),
    ]);

    expect(results.map((result) => result.status)).toEqual([
      400, 400, 400, 400,
    ]);
  });
});

describe('retrying a payment', () => {
  it('refuses a payment without a request key', async () => {
    const invoice = await createInvoiceFor(100);

    const response = await store.call('PATCH', `/api/sales?id=${invoice._id}`, {
      amount: 30,
      paymentMethod: 'UPI',
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      'clientRequestId must be text of 1 to 100 characters.'
    );
    expect((await store.getInvoice(invoice._id))?.customerPaid).toBe(0);
  });

  it('records the same key once when it is sent twice, one after the other', async () => {
    const invoice = await createInvoiceFor(100);

    const first = await pay(invoice._id, 30, 'pay-once');
    const repeat = await pay(invoice._id, 30, 'pay-once');

    expect([first.status, repeat.status]).toEqual([200, 200]);
    expect(repeat.body.data).toMatchObject({ customerPaid: 30, dueAmount: 70 });
    expect(await store.getInvoice(invoice._id)).toMatchObject({
      customerPaid: 30,
      dueAmount: 70,
    });
  });

  it('records the same key once when both arrive together', async () => {
    const invoice = await createInvoiceFor(100);

    const results = await Promise.all([
      pay(invoice._id, 30, 'pay-together'),
      pay(invoice._id, 30, 'pay-together'),
    ]);

    expect(results.map((result) => result.status)).toEqual([200, 200]);
    expect(await store.getInvoice(invoice._id)).toMatchObject({
      customerPaid: 30,
      dueAmount: 70,
    });
  });

  it('refuses the same key with a different amount or method, and keeps the first payment', async () => {
    const invoice = await createInvoiceFor(100);
    await pay(invoice._id, 30, 'pay-changed');

    const otherAmount = await pay(invoice._id, 40, 'pay-changed');
    const otherMethod = await store.call(
      'PATCH',
      `/api/sales?id=${invoice._id}`,
      { amount: 30, paymentMethod: 'Cash', clientRequestId: 'pay-changed' }
    );

    for (const response of [otherAmount, otherMethod]) {
      expect(response.status).toBe(409);
      expect(response.body.message).toBe(
        'This payment was already recorded with a different amount. Reload the bill to see it.'
      );
    }
    expect(await store.getInvoice(invoice._id)).toMatchObject({
      customerPaid: 30,
      dueAmount: 70,
      paymentMethod: 'UPI',
    });
  });

  it('records one of two payments with the same key and different amounts that arrive together', async () => {
    const invoice = await createInvoiceFor(100);

    const results = await Promise.all([
      pay(invoice._id, 30, 'pay-race'),
      pay(invoice._id, 40, 'pay-race'),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    const paid = (await store.getInvoice(invoice._id))?.customerPaid;
    expect([30, 40]).toContain(paid);
  });

  it('replays a key saved before payments kept their details', async () => {
    const invoice = await createInvoiceFor(100);
    await mongoose.connection.db
      .collection('sales')
      .updateOne(
        { _id: new mongoose.Types.ObjectId(invoice._id) },
        {
          $set: {
            customerPaid: 30,
            dueAmount: 70,
            paymentRequestIds: ['pay-old'],
          },
        }
      );

    const repeat = await pay(invoice._id, 50, 'pay-old');

    expect(repeat.status).toBe(200);
    expect((await store.getInvoice(invoice._id))?.customerPaid).toBe(30);
  });

  it('records two payments that have different keys', async () => {
    const invoice = await createInvoiceFor(100);

    const results = await Promise.all([
      pay(invoice._id, 30, 'pay-first'),
      pay(invoice._id, 30, 'pay-second'),
    ]);

    expect(results.map((result) => result.status)).toEqual([200, 200]);
    expect(await store.getInvoice(invoice._id)).toMatchObject({
      customerPaid: 60,
      dueAmount: 40,
    });
  });
});

describe('money on create and edit', () => {
  it('works out the due and status on the server', async () => {
    const item = await store.addItem({ sellingPrice: 100.1 });
    const created = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item, quantity: 1 }], {
        customerPaid: 33.4,
        dueAmount: 999,
        status: 'Paid',
      })
    );

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      customerPaid: 33.4,
      dueAmount: 66.7,
      status: 'Partially Paid',
    });
  });

  it('refuses paid above the total on create and on edit', async () => {
    const item = await store.addItem({ sellingPrice: 100 });
    const body = store.invoiceBody(customer, [{ item, quantity: 1 }]);

    const overpaidCreate = await store.call('POST', '/api/sales', {
      ...body,
      customerPaid: 110,
    });
    expect(overpaidCreate.status).toBe(400);
    expect(await store.getStock(item._id)).toBe(10);

    const created = await store.call('POST', '/api/sales', body);
    const overpaidEdit = await store.call(
      'PUT',
      `/api/sales?id=${created.body.data._id}`,
      { customerPaid: 110, updatedAt: created.body.data.updatedAt }
    );
    expect(overpaidEdit.status).toBe(400);
    expect(await store.getInvoice(created.body.data._id)).toMatchObject({
      customerPaid: 0,
      dueAmount: 100,
    });
  });
});
