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
let client: InstanceType<typeof mongoose.mongo.MongoClient>;
let app: TestApp;

beforeAll(async () => {
  replSet = await startReplicaSet();
  client = await mongoose.mongo.MongoClient.connect(replSet.getUri('test'));
  await client
    .db()
    .collection('sales')
    .insertMany(
      [1, 2, 3].map((number) => ({
        storeId: new mongoose.Types.ObjectId(),
        invoiceNumber: `old-${number}`,
        isActive: true,
        items: [],
      }))
    );
  // Each index build waits 1.5 s, so the unique index is not there when the first bills arrive.
  await client
    .db()
    .admin()
    .command({
      configureFailPoint: 'failCommand',
      mode: 'alwaysOn',
      data: {
        failCommands: ['createIndexes'],
        blockConnection: true,
        blockTimeMS: 1500,
      },
    });
  app = await startTestApp(replSet.getUri('test'));
});

afterAll(async () => {
  await app.stop();
  await client.close();
  await replSet.stop();
});

describe('when the first bills arrive while the unique index is still building', () => {
  it('saves a bill sent twice with the same key once, and the index builds', async () => {
    const store = createStoreClient(app, await createUserAndLogIn(app));
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 10 });
    const body = store.invoiceBody(customer, [{ item, quantity: 2 }], {
      clientRequestId: 'first-bill',
    });

    const results = await Promise.all([
      store.call('POST', '/api/sales', body),
      store.call('POST', '/api/sales', body),
    ]);
    await client.db().admin().command({
      configureFailPoint: 'failCommand',
      mode: 'off',
    });

    expect(results.map((result) => result.status).sort()).toEqual([200, 201]);
    const sales = client.db().collection('sales');
    expect(await sales.countDocuments({ clientRequestId: 'first-bill' })).toBe(
      1
    );
    expect(await store.getStock(item._id)).toBe(8);
    const Sales = (await import('@/models/sales/sales.modal')).default;
    await Sales.init();
    expect(
      (await sales.indexes()).map((index: { name?: string }) => index.name)
    ).toContain('storeId_1_clientRequestId_1');
  });
});
