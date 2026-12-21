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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('after the phone has been idle', () => {
  it('reuses the pooled MongoDB connection instead of opening a new one', async () => {
    expect((await store.call('GET', '/api/sales')).status).toBe(200);
    expect((await store.call('GET', '/api/sales')).status).toBe(200);

    let connectionsCreated = 0;
    const countConnection = () => {
      connectionsCreated += 1;
    };
    const client = mongoose.connection.getClient();
    client.on('connectionCreated', countConnection);
    try {
      await sleep(10_000);
      expect((await store.call('GET', '/api/sales')).status).toBe(200);
    } finally {
      client.off('connectionCreated', countConnection);
    }

    expect(connectionsCreated).toBe(0);
  }, 30_000);
});
