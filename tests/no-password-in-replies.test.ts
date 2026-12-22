import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setUpTestApp, TEST_USER } from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;

beforeAll(async () => {
  setup = await setUpTestApp();
});

afterAll(async () => {
  await setup.tearDown();
});

const findPasswordKeys = (value: unknown, path = 'body'): string[] => {
  if (Array.isArray(value)) {
    return value.flatMap((entry, index) =>
      findPasswordKeys(entry, `${path}[${index}]`)
    );
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, entry]) => [
      ...(key.toLowerCase().includes('password') ? [`${path}.${key}`] : []),
      ...findPasswordKeys(entry, `${path}.${key}`),
    ]);
  }
  return [];
};

const expectNoPasswordHash = (body: unknown) => {
  expect(findPasswordKeys(body)).toEqual([]);
  expect(JSON.stringify(body)).not.toMatch(/\$2[aby]\$/);
};

describe('replies that carry a user never carry the password', () => {
  it('sign-in sends only the id, name, email and token', async () => {
    const signIn = await setup.app.request('POST', '/api/auth', {
      body: TEST_USER,
    });

    expect(signIn.status).toBe(200);
    expectNoPasswordHash(signIn.body);
    expect(Object.keys(signIn.body.data).sort()).toEqual([
      '_id',
      'email',
      'name',
      'token',
    ]);
    expect(signIn.body.data.email).toBe(TEST_USER.email);
  });

  it('the token check sends the user without the password', async () => {
    const verify = await setup.app.request('GET', '/api/auth', {
      bearerToken: setup.token,
    });

    expect(verify.status).toBe(200);
    expectNoPasswordHash(verify.body);
    expect(verify.body.data.email).toBe(TEST_USER.email);
  });

  it('adding a user sends no password, and the new user can sign in', async () => {
    const newUser = {
      name: 'Counter worker',
      email: 'worker@example.test',
      password: 'worker-pass',
    };
    process.env.APPROVED_EMAILS = newUser.email;
    const added = await setup.app.request('PUT', '/api/auth', {
      body: newUser,
      bearerToken: setup.token,
    });
    const signIn = await setup.app.request('POST', '/api/auth', {
      body: { email: newUser.email, password: newUser.password },
    });

    expect([added.status, signIn.status]).toEqual([201, 200]);
    expectNoPasswordHash(added.body);
    expectNoPasswordHash(signIn.body);
  });

  it('the user list sends no password', async () => {
    const list = await setup.app.request('GET', '/api');

    expect(list.status).toBe(200);
    expect(list.body.data.length).toBeGreaterThan(0);
    expectNoPasswordHash(list.body);
  });

  it('a wrong password is still refused', async () => {
    const signIn = await setup.app.request('POST', '/api/auth', {
      body: { email: TEST_USER.email, password: 'wrong-pass' },
    });

    expect(signIn.status).toBe(401);
    expectNoPasswordHash(signIn.body);
  });
});
