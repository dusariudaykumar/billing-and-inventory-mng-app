import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  createUserAndLogIn,
  startTestApp,
  TestApp,
} from './helpers/test-app';
import { startReplicaSet } from './helpers/replica-set';

let replSet: Awaited<ReturnType<typeof startReplicaSet>>;
let app: TestApp;

beforeAll(async () => {
  replSet = await startReplicaSet();
  const client = await mongoose.mongo.MongoClient.connect(
    replSet.getUri('test')
  );
  const storeId = new mongoose.Types.ObjectId();
  // Two stored bills with one key make the unique index build fail.
  await client
    .db()
    .collection('sales')
    .insertMany(
      [1, 2].map((number) => ({
        storeId,
        clientRequestId: 'saved-twice',
        invoiceNumber: `old-${number}`,
        isActive: true,
        items: [],
      }))
    );
  await client.close();
  app = await startTestApp(replSet.getUri('test'));
});

afterAll(async () => {
  await app.stop();
  await replSet.stop();
});

describe('when the unique index cannot be built', () => {
  it('refuses bills with a request key with 503, and still saves web bills', async () => {
    const store = createStoreClient(app, await createUserAndLogIn(app));
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 10 });
    const body = store.invoiceBody(customer, [{ item, quantity: 2 }]);

    const phoneBill = await store.call('POST', '/api/sales', {
      ...body,
      clientRequestId: 'phone-bill',
    });
    const webBill = await store.call('POST', '/api/sales', body);

    expect(phoneBill.status).toBe(503);
    expect(phoneBill.body.message).toBe(
      'The bill was not saved because the server cannot check for duplicate bills yet. Try again in a minute.'
    );
    expect(webBill.status).toBe(201);
    expect(await store.getStock(item._id)).toBe(8);
  });
});
