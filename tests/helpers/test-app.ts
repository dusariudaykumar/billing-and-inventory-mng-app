import { getBillTotals, getLineAmount } from '@/helpers/invoice-amounts';
import bcrypt from 'bcryptjs';
import http from 'http';
import mongoose from 'mongoose';
import { AddressInfo } from 'net';
import { apiResolver } from 'next/dist/server/api-utils/node';
import { inject } from 'vitest';
import { startReplicaSet } from './replica-set';

const ROUTE_LOADERS = {
  '/api/auth': () => import('@/pages/api/auth'),
  '/api/customers': () => import('@/pages/api/customers'),
  '/api/dashboard': () => import('@/pages/api/dashboard'),
  '/api/inventory': () => import('@/pages/api/inventory'),
  '/api/migrate/clone-inventory': () =>
    import('@/pages/api/migrate/clone-inventory'),
  '/api/migrate/store-data': () => import('@/pages/api/migrate/store-data'),
  '/api/invoice/share-link': () => import('@/pages/api/invoice/share-link'),
  '/api/sales': () => import('@/pages/api/sales'),
  '/api/stores': () => import('@/pages/api/stores'),
  '/api/sales/next-invoice-number': () =>
    import('@/pages/api/sales/next-invoice-number'),
};

export const TEST_USER = {
  email: 'owner@example.test',
  password: 'local-pass',
};

export interface ApiResponse {
  status: number;
  body: any;
}

export interface RequestOptions {
  body?: unknown;
  bearerToken?: string;
  cookieToken?: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A request answered by its deadline keeps running; closing the client under it aborts its transaction twice. */
const waitForDatabaseWorkToFinish = async () => {
  const client = mongoose.connection.getClient() as unknown as {
    s?: { activeSessions?: Set<unknown> };
  };
  const activeSessions = client?.s?.activeSessions;
  if (!activeSessions) {
    throw new Error(
      'The MongoDB driver no longer exposes its active sessions; update this test helper.'
    );
  }
  const giveUpAt = Date.now() + 30_000;
  while (activeSessions.size > 0) {
    if (Date.now() > giveUpAt) {
      throw new Error(
        `${activeSessions.size} MongoDB sessions were still running 30 s after the test.`
      );
    }
    await sleep(100);
  }
};

/** Serves the real API routes through Next's own resolver, so tests see the status, cookies and body parsing a client sees. */
export const startTestApp = async (mongoUri: string) => {
  process.env.MONGODB_URI = mongoUri;
  process.env.JWT_SECRET = 'test-secret';

  const routeModules: Record<string, unknown> = {};
  for (const [path, load] of Object.entries(ROUTE_LOADERS)) {
    routeModules[path] = await load();
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    apiResolver(
      req,
      res,
      Object.fromEntries(url.searchParams),
      routeModules[url.pathname],
      {
        previewModeId: '',
        previewModeEncryptionKey: '',
        previewModeSigningKey: '',
      },
      false
    );
  });
  await new Promise<void>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve())
  );
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const request = async (
    method: string,
    path: string,
    { body, bearerToken, cookieToken }: RequestOptions = {}
  ): Promise<ApiResponse> => {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
    };
    if (bearerToken) headers.authorization = `Bearer ${bearerToken}`;
    if (cookieToken) headers.cookie = `token=${cookieToken}`;
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };

  const stop = async () => {
    await new Promise((resolve) => server.close(resolve));
    await waitForDatabaseWorkToFinish();
    await mongoose.connection.close();
  };

  return { baseUrl, request, stop };
};

export type TestApp = Awaited<ReturnType<typeof startTestApp>>;

export const createUserAndLogIn = async (app: TestApp) => {
  await (await import('@/lib/dbConnect')).default();
  const User = (await import('@/models/users/user.model')).default;
  await User.create({
    name: 'Owner',
    email: TEST_USER.email,
    password: await bcrypt.hash(TEST_USER.password, 4),
  });
  const login = await app.request('POST', '/api/auth', { body: TEST_USER });
  if (login.status !== 200) {
    throw new Error(`Test login failed with ${login.status}`);
  }
  return login.body.data.token as string;
};

const signInWithIndexesReady = async (app: TestApp) => {
  const token = await createUserAndLogIn(app);
  await Promise.all(
    mongoose.modelNames().map((name) => mongoose.model(name).init())
  );
  return token;
};

/** Runs the app on the MongoDB server all test files share, in a database of its own. */
export const setUpTestApp = async () => {
  const uri = new URL(inject('sharedMongoUri'));
  uri.pathname = `/test-${new mongoose.Types.ObjectId()}`;
  const app = await startTestApp(uri.toString());
  const token = await signInWithIndexesReady(app);
  return { app, token, tearDown: app.stop };
};

/** For tests that stop MongoDB or make its commands fail, which would break every other file on the shared server. */
export const setUpTestAppOnOwnServer = async () => {
  const replSet = await startReplicaSet();
  const app = await startTestApp(replSet.getUri());
  const token = await signInWithIndexesReady(app);
  const tearDown = async () => {
    await app.stop();
    await replSet.stop();
  };
  return { replSet, app, token, tearDown };
};

/** One store's view of the API, called as the phone calls it: Bearer token and storeId on every request. */
export const createStoreClient = (app: TestApp, token: string) => {
  const storeId = new mongoose.Types.ObjectId().toString();
  // A retry resends the same body, so the invoice date must not change between two calls.
  const invoiceDate = new Date().toISOString();
  // A store refuses a used bill number, so each new bill gets the next one; a retry of a key keeps its number.
  let lastInvoiceNumber = 100;
  const numbersByRequestKey = new Map<unknown, string>();
  const invoiceNumberFor = (clientRequestId: unknown) => {
    if (clientRequestId === undefined) return String(++lastInvoiceNumber);
    if (!numbersByRequestKey.has(clientRequestId)) {
      numbersByRequestKey.set(clientRequestId, String(++lastInvoiceNumber));
    }
    return numbersByRequestKey.get(clientRequestId);
  };
  const withStore = (path: string) =>
    `${path}${path.includes('?') ? '&' : '?'}storeId=${storeId}`;
  // A bill save writes to its store's record, so the store must exist.
  let storeSaved: Promise<unknown> | undefined;
  const saveStore = async () => {
    const Store = (await import('@/models/stores/store.model')).default;
    return Store.create({ _id: storeId, name: 'Test store', code: storeId });
  };
  const call = async (method: string, path: string, body?: unknown) => {
    await (storeSaved ??= saveStore());
    return app.request(method, withStore(path), { body, bearerToken: token });
  };

  const addItem = async (overrides: Record<string, unknown> = {}) => {
    const response = await call('POST', '/api/inventory', {
      name: `Drill bit ${new mongoose.Types.ObjectId()}`,
      purchasePrice: 20,
      sellingPrice: 50,
      quantity: 10,
      units: 'Piece',
      ...overrides,
    });
    if (response.status !== 201) {
      throw new Error(`Adding an item failed with ${response.status}`);
    }
    return response.body.data;
  };

  const addCustomer = async () => {
    const response = await call('POST', '/api/customers', {
      customerID: 'C1',
      name: `Customer ${new mongoose.Types.ObjectId()}`,
      companyName: 'Quarry Works',
      contactDetails: { phone: '9000000000' },
    });
    if (response.status !== 201) {
      throw new Error(`Adding a customer failed with ${response.status}`);
    }
    return response.body.data;
  };

  const changeStock = (
    itemId: string,
    addQuantity: unknown,
    clientRequestId = new mongoose.Types.ObjectId().toString()
  ) =>
    call('PATCH', `/api/inventory?id=${itemId}`, {
      addQuantity,
      clientRequestId,
    });

  const getStock = async (itemId: string) => {
    const Inventory = (await import('@/models/inventory/inventory.model'))
      .default;
    return (await Inventory.findById(itemId).lean())?.quantity;
  };

  const getInvoice = async (invoiceId: string) => {
    const Sales = (await import('@/models/sales/sales.modal')).default;
    return Sales.findById(invoiceId).lean();
  };

  const invoiceBody = (
    customer: { _id: string },
    items: { item: any; quantity: number }[],
    overrides: Record<string, unknown> = {}
  ) => {
    const lines = items.map(({ item, quantity }) => ({
      itemId: item._id,
      name: item.name,
      quantity,
      sellingPrice: item.sellingPrice,
      amount: getLineAmount({ sellingPrice: item.sellingPrice, quantity }),
      discount: 0,
      units: item.units,
      isCustomService: false,
    }));
    const discount = Number(overrides.discount ?? 0);
    const totalAmount = getBillTotals(
      lines.map((line) => line.amount),
      discount
    ).afterDiscountTotalAmount;
    return {
      invoiceNumber: invoiceNumberFor(overrides.clientRequestId),
      invoiceDate,
      customerId: customer._id,
      items: lines,
      totalAmount,
      customerPaid: 0,
      dueAmount: totalAmount,
      discount,
      status: 'Unpaid',
      paymentMethod: 'Cash',
      notes: '',
      ...overrides,
    };
  };

  return {
    storeId,
    call,
    addItem,
    addCustomer,
    changeStock,
    getStock,
    getInvoice,
    invoiceBody,
  };
};

export type StoreClient = ReturnType<typeof createStoreClient>;

export const failNextCommand = (commandName: string) =>
  mongoose.connection.db.admin().command({
    configureFailPoint: 'failCommand',
    mode: { times: 1 },
    data: { failCommands: [commandName], errorCode: 2 },
  });
