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
    console.log(
      `[VX-3a] known email:   ${known.status} ${JSON.stringify(known.body)}\n` +
        `[VX-3a] unknown email: ${unknown.status} ${JSON.stringify(
          unknown.body
        )}`
    );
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
    console.log(
      `[VX-3b] email {$regex:"^c"} (a user starts with c): ${
        startsWithC.status
      } ${JSON.stringify(startsWithC.body)}\n` +
        `[VX-3b] email {$regex:"^z"} (no user starts with z): ${
          startsWithZ.status
        } ${JSON.stringify(startsWithZ.body)}`
    );
    expect(startsWithC.body).toEqual(startsWithZ.body);
  });

  it('email as a query object plus the right password signs in without knowing the email', async () => {
    const reply = await signIn({
      email: { $regex: '^counter' },
      password: realUser.password,
    });
    console.log(
      `[VX-3c] sign-in with email {$regex:"^counter"}: ${reply.status} email in reply=${reply.body?.data?.email}`
    );
    expect(reply.status).not.toBe(200);
  });

  it('answer time: known email with wrong password against unknown email', async () => {
    const time = async (email: string) => {
      const samples: number[] = [];
      for (let i = 0; i < 25; i++) {
        const start = performance.now();
        const reply = await signIn({ email, password: 'wrong-pass' });
        samples.push(performance.now() - start);
        expect(reply.status).toBe(401);
        expect(reply.body.message).toBe('Email or password is wrong.');
      }
      samples.sort((a, b) => a - b);
      return {
        min: samples[0],
        median: samples[12],
        max: samples[24],
      };
    };
    await time('warmup@example.test');
    const known = await time(realUser.email);
    const unknown = await time('nobody@example.test');
    const format = (t: { min: number; median: number; max: number }) =>
      `min ${t.min.toFixed(1)} ms, median ${t.median.toFixed(
        1
      )} ms, max ${t.max.toFixed(1)} ms`;
    console.log(
      `[VX-3d] known email:   ${format(known)}\n[VX-3d] unknown email: ${format(
        unknown
      )}`
    );
    // If every unknown-email answer is faster than every known-email answer, one request tells them apart.
    expect(unknown.max).toBeGreaterThan(known.min);
    // 75 sign-ins at bcrypt cost 10 outlast the 30 s default when the whole suite shares the CPU.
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
    const rows: string[] = [];
    for (const [name, token] of Object.entries(tokens)) {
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
        rows.push(
          `${name} as ${place}: add user ${addUser.status}, store-data ${migrate.status}, clone-inventory ${clone.status}`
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
    rows.push(`no token: ${noToken.map((reply) => reply.status).join(', ')}`);
    console.log('[VX-4a]\n' + rows.join('\n'));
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
    console.log(`[VX-4b] bad Bearer + valid cookie: ${reply.status}`);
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

    const whoAmI = await setup.app.request('GET', '/api/auth', {
      bearerToken: removedUserToken,
    });
    const addUser = await setup.app.request('PUT', '/api/auth', {
      body: {
        name: 'Friend',
        email: 'fourth@example.test',
        password: 'friend-pass',
      },
      bearerToken: removedUserToken,
    });
    const friendSignIn = await signIn({
      email: 'fourth@example.test',
      password: 'friend-pass',
    });
    const migrate = await setup.app.request('POST', '/api/migrate/store-data', {
      bearerToken: removedUserToken,
    });
    console.log(
      `[VX-4c] GET /api/auth with the removed user's token: ${
        whoAmI.status
      } ${JSON.stringify(whoAmI.body)}\n` +
        `[VX-4c] PUT /api/auth (add a user) with it: ${
          addUser.status
        } ${JSON.stringify(addUser.body)}\n` +
        `[VX-4c] the user it added signs in: ${friendSignIn.status}\n` +
        `[VX-4c] POST /api/migrate/store-data with it: ${
          migrate.status
        } ${JSON.stringify(migrate.body)}`
    );
    expect(addUser.status).toBe(401);
    expect(migrate.status).toBe(401);
  });
});
