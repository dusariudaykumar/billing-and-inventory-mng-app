import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  setUpTestApp,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;
let store: StoreClient;
let customer: any;
let item: any;

beforeAll(async () => {
  setup = await setUpTestApp();
});

afterAll(async () => {
  await setup.tearDown();
});

beforeEach(async () => {
  store = createStoreClient(setup.app, setup.token);
  customer = await store.addCustomer();
  item = await store.addItem({ quantity: 10 });
});

const createBillOfTwo = async () => {
  const created = await store.call(
    'POST',
    '/api/sales',
    store.invoiceBody(customer, [{ item, quantity: 2 }])
  );
  expect(created.status).toBe(201);
  return created.body.data;
};

const editToQuantity = (
  loaded: { updatedAt: string },
  quantity: number,
  extra: Record<string, unknown> = {}
) => {
  const { items, totalAmount } = store.invoiceBody(customer, [
    { item, quantity },
  ]);
  return { items, totalAmount, updatedAt: loaded.updatedAt, ...extra };
};

describe('retrying a bill edit with the same clientRequestId', () => {
  it('returns the saved bill with 200 and moves stock once', async () => {
    const bill = await createBillOfTwo();
    expect(await store.getStock(item._id)).toBe(8);
    const edit = editToQuantity(bill, 5, { clientRequestId: 'edit-1' });

    const first = await store.call('PUT', `/api/sales?id=${bill._id}`, edit);
    const retry = await store.call('PUT', `/api/sales?id=${bill._id}`, edit);

    expect([first.status, retry.status]).toEqual([200, 200]);
    expect(first.body.message).toBe('Invoice updated successfully.');
    expect(retry.body.message).toBe('Changes already saved.');
    expect(retry.body.data.items[0].quantity).toBe(5);
    expect(retry.body.data.updatedAt).toBe(first.body.data.updatedAt);
    expect(await store.getStock(item._id)).toBe(5);
  });

  it('refuses the same key with other changes with 409', async () => {
    const bill = await createBillOfTwo();
    const first = await store.call(
      'PUT',
      `/api/sales?id=${bill._id}`,
      editToQuantity(bill, 5, { clientRequestId: 'edit-2' })
    );
    const changedRetry = await store.call(
      'PUT',
      `/api/sales?id=${bill._id}`,
      editToQuantity(bill, 6, { clientRequestId: 'edit-2' })
    );

    expect(first.status).toBe(200);
    expect(changedRetry.status).toBe(409);
    expect(changedRetry.body.code).toBe('EDIT_REQUEST_KEY_REUSED');
    expect(changedRetry.body.message).toBe(
      'These changes were already saved with different details. Reload the bill to see what was saved.'
    );
    expect(await store.getStock(item._id)).toBe(5);
    expect((await store.getInvoice(bill._id))?.items[0].quantity).toBe(5);
  });

  it('still refuses a change from a second device made from a stale copy', async () => {
    const bill = await createBillOfTwo();
    const phoneOne = await store.call(
      'PUT',
      `/api/sales?id=${bill._id}`,
      editToQuantity(bill, 5, { clientRequestId: 'phone-one-edit' })
    );
    const phoneTwo = await store.call(
      'PUT',
      `/api/sales?id=${bill._id}`,
      editToQuantity(bill, 3, { clientRequestId: 'phone-two-edit' })
    );

    expect(phoneOne.status).toBe(200);
    expect(phoneTwo.status).toBe(409);
    expect(phoneTwo.body.code).toBe('CHANGED_ON_ANOTHER_DEVICE');
    expect(await store.getStock(item._id)).toBe(5);
  });

  it('refuses a malformed clientRequestId with 400', async () => {
    const bill = await createBillOfTwo();
    const edit = await store.call(
      'PUT',
      `/api/sales?id=${bill._id}`,
      editToQuantity(bill, 5, { clientRequestId: 'x'.repeat(101) })
    );

    expect(edit.status).toBe(400);
    expect(edit.body.message).toBe(
      'clientRequestId must be text of 1 to 100 characters.'
    );
    expect(await store.getStock(item._id)).toBe(8);
  });

  it('keeps an edit without a key working as before', async () => {
    const bill = await createBillOfTwo();
    const first = await store.call(
      'PUT',
      `/api/sales?id=${bill._id}`,
      editToQuantity(bill, 5)
    );
    const repeat = await store.call(
      'PUT',
      `/api/sales?id=${bill._id}`,
      editToQuantity(bill, 5)
    );

    expect(first.status).toBe(200);
    expect(repeat.status).toBe(409);
    expect(repeat.body.code).toBe('CHANGED_ON_ANOTHER_DEVICE');
    expect((await store.getInvoice(bill._id))?.editRequestIds).toEqual([]);
  });
});
