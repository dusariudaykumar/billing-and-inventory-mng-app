import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  setUpTestAppOnOwnServer,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestAppOnOwnServer>>;
// Failing commits clear the app's connection pool, so failpoints are switched through a client of their own.
let controlClient: InstanceType<typeof mongoose.mongo.MongoClient>;
let store: StoreClient;
let customer: any;
let item: any;

beforeAll(async () => {
  setup = await setUpTestAppOnOwnServer();
  controlClient = await mongoose.mongo.MongoClient.connect(
    setup.replSet.getUri()
  );
  // The server expires an unfinished transaction after 60 s by default; 2 s keeps the test short.
  await mongoose.connection.db
    .admin()
    .command({ setParameter: 1, transactionLifetimeLimitSeconds: 2 });
});

afterAll(async () => {
  await controlClient.close();
  await setup.tearDown();
});

beforeEach(async () => {
  store = createStoreClient(setup.app, setup.token);
  customer = await store.addCustomer();
  item = await store.addItem({ quantity: 10 });
});

const setCommitFailure = (mode: 'alwaysOn' | 'off') =>
  controlClient
    .db()
    .admin()
    .command({
      configureFailPoint: 'failCommand',
      mode,
      data: { failCommands: ['commitTransaction'], closeConnection: true },
    });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const sellTwo = (clientRequestId: string) =>
  store.invoiceBody(customer, [{ item, quantity: 2 }], { clientRequestId });

const timedCreate = async (body: unknown) => {
  const startedAt = Date.now();
  const response = await store.call('POST', '/api/sales', body);
  return { ...response, seconds: (Date.now() - startedAt) / 1000 };
};

const countBills = async (clientRequestId: string) =>
  mongoose.connection.db
    .collection('sales')
    .countDocuments({ clientRequestId });

describe('when commits lose their connection', () => {
  it('saves the bill once when the connection comes back within the time budget', async () => {
    await setCommitFailure('alwaysOn');
    const created = timedCreate(sellTwo('commit-recovers'));
    await sleep(2000);
    await setCommitFailure('off');

    const response = await created;
    expect(response.status).toBe(201);
    expect(response.seconds).toBeLessThan(10);
    expect(await store.getStock(item._id)).toBe(8);
    expect(await countBills('commit-recovers')).toBe(1);
  });

  it('answers 504 "may already be saved" within 10 seconds when every commit fails, and a later retry saves the bill once', async () => {
    await setCommitFailure('alwaysOn');
    const failed = await timedCreate(sellTwo('commit-outage'));
    await setCommitFailure('off');

    expect([failed.status, failed.body.message]).toEqual([
      504,
      'The server did not finish in time. The change may already be saved. Try again to check it safely.',
    ]);
    expect(failed.seconds).toBeLessThan(10);
    expect(await store.getStock(item._id)).toBe(10);

    await sleep(3000);
    const retry = await timedCreate(sellTwo('commit-outage'));
    expect(retry.status).toBe(201);
    expect(await store.getStock(item._id)).toBe(8);
    expect(await countBills('commit-outage')).toBe(1);
  });
});
