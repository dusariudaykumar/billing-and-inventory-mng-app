import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, TestApp } from './helpers/test-app';

let app: TestApp;
let token: string;

beforeAll(async () => {
  app = await startTestApp('mongodb://127.0.0.1:1/cold-start');
  token = jwt.sign({ sub: '65f000000000000000000009' }, 'test-secret');
});

afterAll(async () => {
  await app.stop();
});

describe('when MongoDB cannot be reached on a cold start', () => {
  it('answers 503 within 10 seconds instead of signing the user out', async () => {
    const startedAt = Date.now();
    const [verify, sales] = await Promise.all([
      app.request('GET', '/api/auth', { bearerToken: token }),
      app.request('GET', '/api/sales?storeId=65f000000000000000000001', {
        bearerToken: token,
      }),
    ]);

    expect([verify.status, sales.status]).toEqual([503, 503]);
    expect((Date.now() - startedAt) / 1000).toBeLessThan(10);
  }, 30_000);
});
