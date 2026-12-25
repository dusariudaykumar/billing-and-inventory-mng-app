import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createStoreClient, setUpTestAppOnOwnServer } from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestAppOnOwnServer>>;

beforeAll(async () => {
  setup = await setUpTestAppOnOwnServer();
});
afterAll(async () => {
  await setup.tearDown();
});

const failFindsAfterTheSecond = (isOn: boolean) =>
  mongoose.connection.db.admin().command({
    configureFailPoint: 'failCommand',
    mode: isOn ? { skip: 2 } : 'off',
    data: { failCommands: ['find'], errorCode: 2 },
  });

describe('VX-11 the reply of a saved bill', () => {
  it('a website bill whose reply look-ups fail is not saved and answers 5xx', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 100 });
    const body = store.invoiceBody(customer, [{ item, quantity: 3 }], {
      invoiceNumber: '0300',
    });
    const Sales = (await import('@/models/sales/sales.modal')).default;
    const countSaved = () =>
      Sales.countDocuments({
        storeId: new mongoose.Types.ObjectId(store.storeId),
        isActive: true,
      });

    // The save's first two finds are its used-number and customer checks; the third is the reply's first look-up.
    await failFindsAfterTheSecond(true);
    const first = await store.call('POST', '/api/sales', body);
    await failFindsAfterTheSecond(false);

    const savedAfterFirst = await countSaved();
    const stockAfterFirst = await store.getStock(item._id);
    const sameAgain = await store.call('POST', '/api/sales', body);
    const withNextNumber = await store.call('POST', '/api/sales', {
      ...body,
      invoiceNumber: '0301',
    });
    console.log(
      `[VX-11] first save: ${first.status} ${first.body?.message}\n` +
        `[VX-11] bills saved after it: ${savedAfterFirst}; stock ${item.quantity} -> ${stockAfterFirst}\n` +
        `[VX-11] the user saves the same bill again: ${sameAgain.status} ${sameAgain.body?.message}\n` +
        `[VX-11] the user changes the number as told and saves: ${
          withNextNumber.status
        }; bills saved = ${await countSaved()}; stock = ${await store.getStock(
          item._id
        )}`
    );
    expect(first.status).toBeGreaterThanOrEqual(500);
    expect(savedAfterFirst).toBe(0);
    expect(stockAfterFirst).toBe(100);
    expect(sameAgain.status).toBe(201);
  });
});
