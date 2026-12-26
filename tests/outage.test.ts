import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ApiResponse,
  createStoreClient,
  setUpTestAppOnOwnServer,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestAppOnOwnServer>>;
let store: StoreClient;

beforeAll(async () => {
  setup = await setUpTestAppOnOwnServer();
  store = createStoreClient(setup.app, setup.token);
});

afterAll(async () => {
  await setup.tearDown();
});

const timed = async (call: Promise<ApiResponse>) => {
  const startedAt = Date.now();
  const response = await call;
  return { ...response, seconds: (Date.now() - startedAt) / 1000 };
};

describe('when MongoDB stops while the server is warm', () => {
  it('answers within 10 seconds, 503 where nothing was written and 504 to a single write, keeps the session, and recovers', async () => {
    const customer = await store.addCustomer();
    const item = await store.addItem();
    const invoiceBody = store.invoiceBody(customer, [{ item, quantity: 1 }]);
    expect((await store.call('GET', '/api/sales')).status).toBe(200);

    // Restarting the whole set sends a reconfig, which MongoDB refuses while it updates its own at startup.
    const [mongod] = setup.replSet.servers;
    await mongod.stop({ doCleanup: false, force: false });

    const responses = await Promise.all([
      timed(
        setup.app.request('GET', '/api/auth', { bearerToken: setup.token })
      ),
      timed(store.call('GET', '/api/sales')),
      timed(store.call('POST', '/api/sales', invoiceBody)),
      timed(store.changeStock(item._id, 1)),
    ]);

    // The stock change is one write outside a transaction: the driver may have sent it before the server went away.
    expect(responses.map((response) => response.status)).toEqual([
      503, 503, 503, 504,
    ]);
    for (const response of responses) {
      expect(response.seconds).toBeLessThan(10);
    }

    await mongod.start(true);
    // Connecting waits for the restarted server to be writable, so the app gets one request and no retry.
    const client = await mongoose.mongo.MongoClient.connect(
      setup.replSet.getUri(),
      { serverSelectionTimeoutMS: 60_000 }
    );
    await client.close();
    const verify = await setup.app.request('GET', '/api/auth', {
      bearerToken: setup.token,
    });
    expect(verify.status).toBe(200);
  });
});
