import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  setUpTestApp,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;
let store: StoreClient;

beforeAll(async () => {
  setup = await setUpTestApp();
  store = createStoreClient(setup.app, setup.token);
});

afterAll(async () => {
  await setup.tearDown();
});

const TRIES = 20;

/** Active bills with a due whose customer is deleted: To collect leaves these out. */
const countDuesUnderDeletedCustomers = async () => {
  const deletedCustomerIds = await mongoose.connection.db
    .collection('customers')
    .distinct('_id', {
      storeId: new mongoose.Types.ObjectId(store.storeId),
      isActive: false,
    });
  return mongoose.connection.db.collection('sales').countDocuments({
    customerId: { $in: deletedCustomerIds },
    isActive: true,
    dueAmount: { $gt: 0 },
  });
};

describe('VF-002 a bill and its customer’s delete sent at the same moment', () => {
  it(`never both succeed in ${TRIES} tries, so no due is left under a deleted customer`, async () => {
    const item = await store.addItem({ quantity: 1000 });
    const outcomes: string[] = [];
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const customer = await store.addCustomer();
      const [bill, removal] = await Promise.all([
        store.call(
          'POST',
          '/api/sales',
          store.invoiceBody(customer, [{ item, quantity: 1 }], {
            clientRequestId: new mongoose.Types.ObjectId().toString(),
          })
        ),
        store.call('DELETE', `/api/customers?id=${customer._id}`),
      ]);
      outcomes.push(
        `${bill.status} ${bill.body.message} | ${removal.status} ${removal.body.message}`
      );
    }
    console.log(`[VF-002]\n${outcomes.join('\n')}`);

    const bothSaved = outcomes.filter((outcome) =>
      /^201 .* \| 200 /.test(outcome)
    );
    expect(bothSaved).toEqual([]);
    for (const outcome of outcomes) {
      expect(outcome).toMatch(
        /^(201 Invoice created successfully\. \| 409 This customer owes ₹50 on 1 bill\. Clear the dues before you delete the customer\.|400 This customer was not found in this store\. \| 200 Customer deleted successfully)$/
      );
    }
    expect(await countDuesUnderDeletedCustomers()).toBe(0);
  }, 120_000);
});

describe('VF-002 an edit that raises a paid bill and the customer’s delete sent at the same moment', () => {
  it(`never both succeed in ${TRIES} tries`, async () => {
    const item = await store.addItem({ quantity: 1000 });
    const outcomes: string[] = [];
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const customer = await store.addCustomer();
      const paidBill = (
        await store.call(
          'POST',
          '/api/sales',
          store.invoiceBody(customer, [{ item, quantity: 1 }], {
            customerPaid: 50,
          })
        )
      ).body.data;
      const raised = store.invoiceBody(customer, [{ item, quantity: 2 }]);
      const [edit, removal] = await Promise.all([
        store.call('PUT', `/api/sales?id=${paidBill._id}`, {
          updatedAt: paidBill.updatedAt,
          items: raised.items,
          totalAmount: raised.totalAmount,
          discount: 0,
        }),
        store.call('DELETE', `/api/customers?id=${customer._id}`),
      ]);
      outcomes.push(`${edit.status} | ${removal.status}`);
    }
    console.log(`[VF-002 edit]\n${outcomes.join('\n')}`);

    expect(outcomes.filter((outcome) => outcome === '200 | 200')).toEqual([]);
    expect(await countDuesUnderDeletedCustomers()).toBe(0);
  }, 120_000);
});
