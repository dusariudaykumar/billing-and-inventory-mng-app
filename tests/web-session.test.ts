import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const storage = new Map<string, string>();

beforeEach(() => {
  storage.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const signInThenVerifyWith = async (verifyStatus: number) => {
  vi.stubGlobal('fetch', async (request: Request) =>
    request.method === 'POST'
      ? jsonResponse({ success: true, data: { _id: 'u1', name: 'Owner' } })
      : jsonResponse(
          { success: false, message: 'Database unavailable' },
          verifyStatus
        )
  );
  const { makeStore } = await import('@/store');
  const { authApi } = await import('@/store/services/auth');
  const store = makeStore();

  await store
    .dispatch(
      authApi.endpoints.login.initiate({ email: 'o@x.test', password: 'p' })
    )
    .unwrap();
  await store.dispatch(authApi.endpoints.verifyUser.initiate());
  return store.getState().authSlice;
};

describe('the web session when verifying the token fails', () => {
  it('keeps the user signed in when the server answers 503', async () => {
    const session = await signInThenVerifyWith(503);

    expect(session.isAuthenticated).toBe(true);
    expect(session.user).toMatchObject({ name: 'Owner' });
    expect(storage.has('srd-user')).toBe(true);
  });

  it('signs the user out when the server answers 401', async () => {
    const session = await signInThenVerifyWith(401);

    expect(session.isAuthenticated).toBe(false);
    expect(storage.size).toBe(0);
  });
});
