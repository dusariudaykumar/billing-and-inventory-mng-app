import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHangingProxy } from './helpers/hanging-proxy';
import {
  ApiResponse,
  createStoreClient,
  createUserAndLogIn,
  startTestApp,
  StoreClient,
  TEST_USER,
  TestApp,
} from './helpers/test-app';
import { startReplicaSet } from './helpers/replica-set';

let replSet: Awaited<ReturnType<typeof startReplicaSet>>;
let proxy: Awaited<ReturnType<typeof startHangingProxy>>;
let app: TestApp;
let token: string;
let store: StoreClient;

beforeAll(async () => {
  replSet = await startReplicaSet();
  proxy = await startHangingProxy(Number(new URL(replSet.getUri()).port));
  app = await startTestApp(proxy.uri);
  token = await createUserAndLogIn(app);
  await Promise.all(
    mongoose.modelNames().map((name) => mongoose.model(name).init())
  );
  store = createStoreClient(app, token);
});

afterAll(async () => {
  await app.stop();
  await proxy.stop();
  await replSet.stop();
});

const timed = async (call: Promise<ApiResponse>) => {
  const startedAt = Date.now();
  const response = await call;
  return { ...response, seconds: (Date.now() - startedAt) / 1000 };
};

describe('when the MongoDB connection hangs without closing', () => {
  it('answers within 10 seconds, 503 to reads and 504 to writes, and recovers when the network returns', async () => {
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 10 });
    const sold = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item, quantity: 1 }])
    );
    expect(sold.status).toBe(201);
    const invoice = sold.body.data;

    proxy.hang();
    const responses = await Promise.all([
      timed(app.request('GET', '/api/auth', { bearerToken: token })),
      timed(app.request('POST', '/api/auth', { body: TEST_USER })),
      timed(store.call('GET', '/api/sales')),
      timed(
        store.call(
          'POST',
          '/api/sales',
          store.invoiceBody(customer, [{ item, quantity: 2 }], {
            clientRequestId: 'during-hang',
          })
        )
      ),
      timed(
        store.call('PUT', `/api/sales?id=${invoice._id}`, {
          notes: 'Saved during the hang',
          updatedAt: invoice.updatedAt,
        })
      ),
      timed(
        store.call('PATCH', `/api/sales?id=${invoice._id}`, {
          amount: 10,
          paymentMethod: 'Cash',
          clientRequestId: 'pay-during-hang',
        })
      ),
      timed(store.changeStock(item._id, 1)),
    ]);

    const unreachable = {
      status: 503,
      message: 'The database is not reachable. Try again in a minute.',
    };
    const mayBeSaved = {
      status: 504,
      message:
        'The server did not finish in time. The change may already be saved. Try again to check it safely.',
    };
    expect(
      responses.map(({ status, body }) => ({ status, message: body?.message }))
    ).toEqual([
      unreachable,
      unreachable,
      unreachable,
      mayBeSaved,
      mayBeSaved,
      mayBeSaved,
      mayBeSaved,
    ]);
    for (const response of responses) {
      expect(response.seconds).toBeLessThan(10);
    }

    proxy.resume();
    const recovered = await store.call('GET', '/api/sales');
    expect(recovered.status).toBe(200);
  }, 60_000);
});
