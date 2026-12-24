import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setUpTestApp, TEST_USER } from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;

const realUser = {
  name: 'Counter',
  email: 'counter@example.test',
  password: 'counter-pass',
};

beforeAll(async () => {
  setup = await setUpTestApp();
  process.env.APPROVED_EMAILS = [
    realUser.email,
    'second@example.test',
    'third@example.test',
    'fourth@example.test',
    'fifth@example.test',
  ].join(',');
  // Added through the real route, so the password hash has the production cost of 10.
  const added = await setup.app.request('PUT', '/api/auth', {
    body: realUser,
    bearerToken: setup.token,
  });
  if (added.status !== 201) throw new Error(`Add user failed ${added.status}`);
});
afterAll(async () => {
  await setup.tearDown();
});

const signIn = (body: unknown) =>
  setup.app.request('POST', '/api/auth', { body });

describe('VX-3 a stranger learns which emails have an account', () => {
  it('password sent as a number: known email and unknown email must answer the same', async () => {
    const known = await signIn({ email: realUser.email, password: 12345678 });
    const unknown = await signIn({
      email: 'nobody@example.test',
      password: 12345678,
    });
    expect(known.body).toEqual(unknown.body);
  });

  it('email sent as a query object: must be refused, not matched against the users', async () => {
    const startsWithC = await signIn({
      email: { $regex: '^c' },
      password: 12345678,
    });
    const startsWithZ = await signIn({
      email: { $regex: '^z' },
      password: 12345678,
    });
    expect(startsWithC.body).toEqual(startsWithZ.body);
  });

  it('email as a query object plus the right password signs in without knowing the email', async () => {
    const reply = await signIn({
      email: { $regex: '^counter' },
      password: realUser.password,
    });
    expect(reply.status).not.toBe(200);
  });

  it('answer time: known email with wrong password against unknown email', async () => {
    const time = async (email: string, signIns: number) => {
      const samples: number[] = [];
      for (let i = 0; i < signIns; i++) {
        const start = performance.now();
        const reply = await signIn({ email, password: 'wrong-pass' });
        samples.push(performance.now() - start);
        expect(reply.status).toBe(401);
        expect(reply.body.message).toBe('Email or password is wrong.');
      }
      return { min: Math.min(...samples), max: Math.max(...samples) };
    };
    await time('warmup@example.test', 1);
    const known = await time(realUser.email, 10);
    const unknown = await time('nobody@example.test', 10);
    // If every unknown-email answer is faster than every known-email answer, one request tells them apart.
    expect(unknown.max).toBeGreaterThan(known.min);
    // 21 sign-ins at bcrypt cost 10 can outlast the 30 s default when other work shares the CPU.
  }, 120_000);
});

describe('VX-4 who may add a user or run a migration', () => {
  const sign = (payload: object, secret: string, options: jwt.SignOptions) =>
    jwt.sign(payload, secret, options);

  it('refuses expired, wrong-secret, unsigned and garbage tokens as header and as cookie', async () => {
    const User = (await import('@/models/users/user.model')).default;
    const owner = await User.findOne({ email: TEST_USER.email }).lean();
    const tokens = {
      expired: sign({ sub: owner!._id }, 'test-secret', { expiresIn: -10 }),
      wrongSecret: sign({ sub: owner!._id }, 'other-secret', {
        expiresIn: '7d',
      }),
      unsigned: sign({ sub: owner!._id }, '', { algorithm: 'none' as any }),
      garbage: 'abc.def.ghi',
    };
    for (const token of Object.values(tokens)) {
      for (const place of ['bearerToken', 'cookieToken'] as const) {
        const addUser = await setup.app.request('PUT', '/api/auth', {
          body: {
            name: 'X',
            email: 'second@example.test',
            password: 'p4ssw0rd',
          },
          [place]: token,
        });
        const migrate = await setup.app.request(
          'POST',
          '/api/migrate/store-data',
          { [place]: token }
        );
        const clone = await setup.app.request(
          'POST',
          '/api/migrate/clone-inventory',
          { [place]: token }
        );
        expect([addUser.status, migrate.status, clone.status]).toEqual([
          401, 401, 401,
        ]);
      }
    }
    const noToken = await Promise.all([
      setup.app.request('PUT', '/api/auth', {
        body: { name: 'X', email: 'second@example.test', password: 'p4ssw0rd' },
      }),
      setup.app.request('POST', '/api/migrate/store-data'),
      setup.app.request('POST', '/api/migrate/clone-inventory'),
      setup.app.request('GET', '/api/migrate/store-data'),
    ]);
    expect(noToken.map((reply) => reply.status)).toEqual([401, 401, 401, 401]);
  });

  it('a valid cookie does not rescue a bad Bearer header, and the reverse', async () => {
    const reply = await fetch(`${setup.app.baseUrl}/api/auth`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer not-a-token',
        cookie: `token=${setup.token}`,
      },
      body: JSON.stringify({
        name: 'X',
        email: 'third@example.test',
        password: 'p4ssw0rd',
      }),
    });
    expect(reply.status).toBe(401);
  });

  it('the token of a user who was removed must not add a user or run a migration', async () => {
    const login = await signIn({
      email: realUser.email,
      password: realUser.password,
    });
    expect(login.status).toBe(200);
    const removedUserToken = login.body.data.token as string;
    const User = (await import('@/models/users/user.model')).default;
    await User.deleteOne({ email: realUser.email });

    const addUser = await setup.app.request('PUT', '/api/auth', {
      body: {
        name: 'Friend',
        email: 'fourth@example.test',
        password: 'friend-pass',
      },
      bearerToken: removedUserToken,
    });
    const migrate = await setup.app.request('POST', '/api/migrate/store-data', {
      bearerToken: removedUserToken,
    });
    expect(addUser.status).toBe(401);
    expect(migrate.status).toBe(401);
  });
});
