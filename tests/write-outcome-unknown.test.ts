import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHangingProxy } from './helpers/hanging-proxy';
import {
  createStoreClient,
  createUserAndLogIn,
  startTestApp,
  StoreClient,
  TestApp,
} from './helpers/test-app';
import { startReplicaSet } from './helpers/replica-set';

let replSet: Awaited<ReturnType<typeof startReplicaSet>>;
let proxy: Awaited<ReturnType<typeof startHangingProxy>>;
let app: TestApp;
let store: StoreClient;
// Checks read MongoDB directly, not through the stalled proxy.
let directClient: InstanceType<typeof mongoose.mongo.MongoClient>;

beforeAll(async () => {
  replSet = await startReplicaSet();
  proxy = await startHangingProxy(Number(new URL(replSet.getUri()).port));
  app = await startTestApp(proxy.uri);
  const token = await createUserAndLogIn(app);
  await Promise.all(
    mongoose.modelNames().map((name) => mongoose.model(name).init())
  );
  store = createStoreClient(app, token);
  directClient = await mongoose.mongo.MongoClient.connect(replSet.getUri());
});

afterAll(async () => {
  await directClient.close();
  await app.stop();
  await proxy.stop();
  await replSet.stop();
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const MAY_BE_SAVED =
  'The server did not finish in time. The change may already be saved. Try again to check it safely.';

describe('VF-003 a bill save that passes the deadline while MongoDB is paused', () => {
  it('answers 504 "may already be saved", and the same request key later finds the one saved bill', async () => {
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 10 });
    const body = store.invoiceBody(customer, [{ item, quantity: 1 }], {
      clientRequestId: 'saved-after-deadline',
    });
    const bills = () =>
      directClient
        .db()
        .collection('sales')
        .countDocuments({ clientRequestId: 'saved-after-deadline' });

    proxy.stall();
    const startedAt = Date.now();
    const late = await store.call('POST', '/api/sales', body);
    const seconds = (Date.now() - startedAt) / 1000;
    proxy.release();
    for (let wait = 0; wait < 50 && (await bills()) === 0; wait++) {
      await sleep(200);
    }
    const billsAfterRelease = await bills();
    const again = await store.call('POST', '/api/sales', body);

    console.log(
      `[VF-003] paused create: ${late.status} ${late.body?.message} (${seconds} s); bills after release: ${billsAfterRelease}; same key again: ${again.status} ${again.body?.message}`
    );
    expect([late.status, late.body.message]).toEqual([504, MAY_BE_SAVED]);
    expect(seconds).toBeLessThan(10);
    expect(billsAfterRelease).toBe(1);
    expect([again.status, again.body.message]).toEqual([
      200,
      'Invoice already saved.',
    ]);
    expect(await bills()).toBe(1);
    expect(await store.getStock(item._id)).toBe(9);
  }, 60_000);

  it('keeps 503 for a read that passes the deadline', async () => {
    proxy.stall();
    const late = await store.call('GET', '/api/sales');
    proxy.release();

    expect([late.status, late.body.message]).toEqual([
      503,
      'The database is not reachable. Try again in a minute.',
    ]);
  }, 30_000);
});

describe('VF-003 a single write whose retry finds no server', () => {
  // The driver retries a write after a network error and, when no server answers, throws the server-selection error alone.
  const replyTo = async (method: string, error: unknown) => {
    const { markIfRouteWrites, sendErrorResponse } = await import(
      '@/lib/api-error'
    );
    const reply: { status?: number; body?: any } = {};
    const res: any = {
      status: (status: number) => {
        reply.status = status;
        return res;
      },
      json: (body: unknown) => {
        reply.body = body;
        return res;
      },
    };
    markIfRouteWrites({ method } as any, res, ['PATCH']);
    sendErrorResponse(res, error, 'test');
    return [reply.status, reply.body.message];
  };
  const noServer = () =>
    new mongoose.mongo.MongoServerSelectionError('Server selection timed out', {
      type: 'ReplicaSetNoPrimary',
    } as any);

  it('answers 504 "may already be saved" to a write, and 503 to a read', async () => {
    expect(await replyTo('PATCH', noServer())).toEqual([504, MAY_BE_SAVED]);
    expect(await replyTo('GET', noServer())).toEqual([
      503,
      'The database is not reachable. Try again in a minute.',
    ]);
  });
});
