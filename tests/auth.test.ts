import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setUpTestApp } from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;
const salesPath = '/api/sales?storeId=65f000000000000000000001';

beforeAll(async () => {
  setup = await setUpTestApp();
});

afterAll(async () => {
  await setup.tearDown();
});

describe('signing in from the phone and the web', () => {
  it('accepts the login token as a Bearer header', async () => {
    const sales = await setup.app.request('GET', salesPath, {
      bearerToken: setup.token,
    });
    const verify = await setup.app.request('GET', '/api/auth', {
      bearerToken: setup.token,
    });

    expect(sales.status).toBe(200);
    expect(verify.status).toBe(200);
    expect(verify.body.data.email).toBe('owner@example.test');
  });

  it('still accepts the cookie', async () => {
    const sales = await setup.app.request('GET', salesPath, {
      cookieToken: setup.token,
    });
    const verify = await setup.app.request('GET', '/api/auth', {
      cookieToken: setup.token,
    });

    expect([sales.status, verify.status]).toEqual([200, 200]);
  });

  it('refuses a request without a token or with a bad one', async () => {
    const missing = await setup.app.request('GET', salesPath);
    const wrong = await setup.app.request('GET', salesPath, {
      bearerToken: 'not-a-token',
    });
    const verifyWrong = await setup.app.request('GET', '/api/auth', {
      bearerToken: 'not-a-token',
    });

    expect([missing.status, wrong.status, verifyWrong.status]).toEqual([
      401, 401, 401,
    ]);
  });
});
