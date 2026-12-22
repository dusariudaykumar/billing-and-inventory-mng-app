import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  setUpTestApp,
  StoreClient,
  TEST_USER,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;
let store: StoreClient;
let customer: any;
let item: any;

beforeAll(async () => {
  setup = await setUpTestApp();
});

afterAll(async () => {
  await setup.tearDown();
});

beforeEach(async () => {
  store = createStoreClient(setup.app, setup.token);
  customer = await store.addCustomer();
  item = await store.addItem({ quantity: 1000 });
});

const billNumbered = (
  invoiceNumber: string,
  overrides: Record<string, unknown> = {}
) =>
  store.invoiceBody(customer, [{ item, quantity: 1 }], {
    invoiceNumber,
    ...overrides,
  });

const createBill = (invoiceNumber: string) =>
  store.call('POST', '/api/sales', billNumbered(invoiceNumber));

const editBill = (bill: any, changes: Record<string, unknown>) =>
  store.call('PUT', `/api/sales?id=${bill._id}`, {
    updatedAt: bill.updatedAt,
    ...changes,
  });

const nextInvoiceNumber = async () => {
  const response = await store.call('GET', '/api/sales/next-invoice-number');
  expect(response.status).toBe(200);
  return response.body.data.invoiceNumber;
};

describe('adding a user', () => {
  const newUser = {
    name: 'Second counter',
    email: 'counter@example.test',
    password: 'counter-pass',
  };

  it('refuses a stranger without a sign-in token', async () => {
    process.env.APPROVED_EMAILS = newUser.email;
    const withoutToken = await setup.app.request('PUT', '/api/auth', {
      body: newUser,
    });
    const withBadToken = await setup.app.request('PUT', '/api/auth', {
      body: newUser,
      bearerToken: 'not-a-token',
    });

    expect([withoutToken.status, withBadToken.status]).toEqual([401, 401]);
    expect(withoutToken.body.message).toBe('Sign in to add a user.');
    const signIn = await setup.app.request('POST', '/api/auth', {
      body: { email: newUser.email, password: newUser.password },
    });
    expect(signIn.status).toBe(401);
  });

  it('adds the user for a signed-in user, and the new user can sign in', async () => {
    process.env.APPROVED_EMAILS = newUser.email;
    const added = await setup.app.request('PUT', '/api/auth', {
      body: newUser,
      cookieToken: setup.token,
    });

    expect(added.status).toBe(201);
    const signIn = await setup.app.request('POST', '/api/auth', {
      body: { email: newUser.email, password: newUser.password },
    });
    expect(signIn.status).toBe(200);
  });

  it('accepts an approved email written with spaces and capital letters', async () => {
    process.env.APPROVED_EMAILS = ' Owner@Example.test , , Ravi@Example.test ';
    const added = await setup.app.request('PUT', '/api/auth', {
      body: { name: 'Ravi', email: 'ravi@example.test', password: 'ravi-pass' },
      cookieToken: setup.token,
    });

    expect(added.status).toBe(201);
    const signIn = await setup.app.request('POST', '/api/auth', {
      body: { email: 'ravi@example.test', password: 'ravi-pass' },
    });
    expect(signIn.status).toBe(200);
  });

  it('accepts a typed email with capital letters and stores it in small letters', async () => {
    process.env.APPROVED_EMAILS = 'owner@example.test,sita@example.test';
    const added = await setup.app.request('PUT', '/api/auth', {
      body: {
        name: 'Sita',
        email: ' Sita@Example.test ',
        password: 'sita-pass',
      },
      cookieToken: setup.token,
    });

    expect(added.status).toBe(201);
    const signIn = await setup.app.request('POST', '/api/auth', {
      body: { email: 'sita@example.test', password: 'sita-pass' },
    });
    expect(signIn.status).toBe(200);
  });

  it('still refuses an email that is not on the list', async () => {
    process.env.APPROVED_EMAILS = 'owner@example.test, ,';
    const added = await setup.app.request('PUT', '/api/auth', {
      body: {
        name: 'Stranger',
        email: 'stranger@example.test',
        password: 'x-pass-1',
      },
      cookieToken: setup.token,
    });

    expect(added.status).toBe(403);
    expect(added.body.message).toBe(
      'This email is not approved yet. Ask the owner to approve it, then try again.'
    );
  });
});

describe('signing in with wrong details', () => {
  it('gives the same answer for an unknown email and a wrong password', async () => {
    const unknownEmail = await setup.app.request('POST', '/api/auth', {
      body: { email: 'nobody@example.test', password: TEST_USER.password },
    });
    const wrongPassword = await setup.app.request('POST', '/api/auth', {
      body: { email: TEST_USER.email, password: 'wrong-pass' },
    });

    for (const response of [unknownEmail, wrongPassword]) {
      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Email or password is wrong.');
    }
  });
});

describe('bill numbers', () => {
  it('refuses a new bill with a number another bill of the store uses, compared trimmed', async () => {
    expect((await createBill('0114')).status).toBe(201);

    const repeat = await createBill(' 0114 ');

    expect(repeat.status).toBe(409);
    expect(repeat.body.message).toBe(
      'Invoice number 0114 is already used in this store.'
    );
    expect(repeat.body.code).toBe('INVOICE_NUMBER_USED');
  });

  it('lets another store use the same number', async () => {
    expect((await createBill('0114')).status).toBe(201);
    const otherStore = createStoreClient(setup.app, setup.token);
    const otherCustomer = await otherStore.addCustomer();
    const otherItem = await otherStore.addItem();

    const response = await otherStore.call(
      'POST',
      '/api/sales',
      otherStore.invoiceBody(
        otherCustomer,
        [{ item: otherItem, quantity: 1 }],
        {
          invoiceNumber: '0114',
        }
      )
    );

    expect(response.status).toBe(201);
  });

  it('refuses an edit to a number another bill uses', async () => {
    await createBill('0114');
    const second = (await createBill('0115')).body.data;

    const response = await editBill(second, { invoiceNumber: '0114' });

    expect(response.status).toBe(409);
    expect(response.body.message).toBe(
      'Invoice number 0114 is already used in this store.'
    );
    expect(response.body.code).toBe('INVOICE_NUMBER_USED');
  });

  it('saves an edit that keeps the number, even when an old bill shares it', async () => {
    const first = (await createBill('0114')).body.data;
    await mongoose.connection.db.collection('sales').insertOne({
      ...first,
      _id: new mongoose.Types.ObjectId(),
      storeId: new mongoose.Types.ObjectId(store.storeId),
      customerId: new mongoose.Types.ObjectId(customer._id),
    });

    const response = await editBill(first, {
      invoiceNumber: '0114',
      notes: 'Delivered at the gate',
    });

    expect(response.status).toBe(200);
    expect(response.body.data.notes).toBe('Delivered at the gate');
  });

  it("refuses a deleted bill's number on a new bill and on an edit, and says the bill was deleted", async () => {
    const deleted = (await createBill('0114')).body.data;
    await store.call('DELETE', `/api/sales?id=${deleted._id}`);
    const other = (await createBill('0115')).body.data;

    const created = await createBill('0114');
    const edited = await editBill(other, { invoiceNumber: ' 0114 ' });

    const message =
      'Invoice number 0114 was used by a deleted bill in this store. Use another number.';
    expect([created.status, created.body.message]).toEqual([409, message]);
    expect([edited.status, edited.body.message]).toEqual([409, message]);
    expect([created.body.code, edited.body.code]).toEqual([
      'INVOICE_NUMBER_USED',
      'INVOICE_NUMBER_USED',
    ]);
  });

  it('says a number is in use when an active bill and a deleted bill both hold it', async () => {
    const deleted = (await createBill('0116')).body.data;
    await store.call('DELETE', `/api/sales?id=${deleted._id}`);
    const active = (await createBill('0117')).body.data;
    await mongoose.connection.db
      .collection('sales')
      .updateOne(
        { _id: new mongoose.Types.ObjectId(active._id) },
        { $set: { invoiceNumber: '0116' } }
      );

    const response = await createBill('0116');

    expect(response.status).toBe(409);
    expect(response.body.message).toBe(
      'Invoice number 0116 is already used in this store.'
    );
    expect(response.body.code).toBe('INVOICE_NUMBER_USED');
  });

  it('refuses an empty number and one longer than 20 characters', async () => {
    for (const invoiceNumber of ['', '   ', 'A'.repeat(21)]) {
      const response = await createBill(invoiceNumber);
      expect(response.status).toBe(400);
      expect(response.body.message).toBe(
        'Enter an invoice number of at most 20 characters.'
      );
    }
    expect((await createBill('B'.repeat(20))).status).toBe(201);
  });

  it('keeps an old bill with a long number editable while its number stays', async () => {
    const bill = (await createBill('0200')).body.data;
    await mongoose.connection.db
      .collection('sales')
      .updateOne(
        { _id: new mongoose.Types.ObjectId(bill._id) },
        { $set: { invoiceNumber: 'OLD-FORMAT-NUMBER-2023-0001' } }
      );

    const response = await editBill(bill, {
      invoiceNumber: 'OLD-FORMAT-NUMBER-2023-0001',
      notes: 'Paid by cheque',
    });

    expect(response.status).toBe(200);
  });

  it('checks for a used number through the storeId index', async () => {
    const Sales = (await import('@/models/sales/sales.modal')).default;
    const { usedInvoiceNumberFilter } = await import(
      '@/models/sales/sales.service'
    );
    // The explain command itself, because a cursor's explain leaves its session open.
    const plan: any = await mongoose.connection.db.command({
      explain: {
        find: Sales.collection.collectionName,
        filter: usedInvoiceNumberFilter(
          new mongoose.Types.ObjectId(store.storeId),
          '0114'
        ),
      },
      verbosity: 'queryPlanner',
    });

    const planText = JSON.stringify(plan.queryPlanner.winningPlan);
    expect(planText).toContain('IXSCAN');
    expect(planText).toContain('storeId');
  });
});

describe('the next free bill number', () => {
  it('is 1 for a store with no bills', async () => {
    expect(await nextInvoiceNumber()).toBe('1');
  });

  it('follows the highest number after a gap, keeping its width', async () => {
    for (const number of ['0248', '0250', 'INV-999', '12A']) {
      expect((await createBill(number)).status).toBe(201);
    }

    expect(await nextInvoiceNumber()).toBe('0251');
  });

  it('follows the highest number when old bills repeat it', async () => {
    const first = (await createBill('0300')).body.data;
    await mongoose.connection.db.collection('sales').insertOne({
      ...first,
      _id: new mongoose.Types.ObjectId(),
      storeId: new mongoose.Types.ObjectId(store.storeId),
      customerId: new mongoose.Types.ObjectId(customer._id),
    });

    expect(await nextInvoiceNumber()).toBe('0301');
  });

  it("counts a deleted bill's number, so it is never given again", async () => {
    await createBill('0010');
    const deleted = (await createBill('0099')).body.data;
    await store.call('DELETE', `/api/sales?id=${deleted._id}`);

    expect(await nextInvoiceNumber()).toBe('0100');
  });
});

describe('amount limits', () => {
  const PRICE_MESSAGE = 'The price can be at most ₹9,99,99,999.99.';
  const QUANTITY_MESSAGE = 'The quantity can be at most 1,00,000.';
  const STOCK_MESSAGE = 'Stock can be at most 1,00,000.';
  const TOTAL_MESSAGE = 'The bill total can be at most ₹9,99,99,99,999.99.';

  const customLine = (sellingPrice: number, quantity: number) => ({
    itemId: 'custom-1',
    name: 'Cutting charge',
    quantity,
    sellingPrice,
    amount: sellingPrice * quantity,
    discount: 0,
    units: 'Piece',
    isCustomService: true,
  });

  const billWithLines = (lines: any[], invoiceNumber: string) => {
    const totalAmount = lines.reduce((sum, line) => sum + line.amount, 0);
    return {
      ...billNumbered(invoiceNumber),
      items: lines,
      totalAmount,
      dueAmount: totalAmount,
    };
  };

  it('refuses a bill above each limit with its message, and takes the limits themselves', async () => {
    const cases = [
      [customLine(100_000_000, 1), PRICE_MESSAGE],
      [customLine(1, 100_001), QUANTITY_MESSAGE],
    ] as const;
    for (const [line, message] of cases) {
      const response = await store.call(
        'POST',
        '/api/sales',
        billWithLines([line], 'L1')
      );
      expect(response.status).toBe(400);
      expect(response.body.message).toBe(message);
    }

    const overTotal = await store.call(
      'POST',
      '/api/sales',
      billWithLines([customLine(99_999_999.99, 100), customLine(1, 1)], 'L2')
    );
    expect(overTotal.status).toBe(400);
    expect(overTotal.body.message).toBe(TOTAL_MESSAGE);

    const atLimits = await store.call(
      'POST',
      '/api/sales',
      billWithLines([customLine(99_999_999.99, 100)], 'L3')
    );
    expect(atLimits.status).toBe(201);
    expect(atLimits.body.data.totalAmount).toBe(9_999_999_999);
  });

  it('refuses an edit above a limit', async () => {
    const bill = (await createBill('0500')).body.data;

    const response = await editBill(bill, {
      items: [customLine(1, 100_001)],
      totalAmount: 100_001,
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(QUANTITY_MESSAGE);
  });

  it('refuses an item price or stock above the limit on add and edit', async () => {
    const tooDear = await store.call('POST', '/api/inventory', {
      name: 'Granite slab',
      purchasePrice: 20,
      sellingPrice: 100_000_000,
      quantity: 1,
      units: 'Piece',
    });
    const tooMany = await store.call('POST', '/api/inventory', {
      name: 'Granite slab',
      purchasePrice: 20,
      sellingPrice: 50,
      quantity: 100_001,
      units: 'Piece',
    });
    const editTooMany = await store.call(
      'PUT',
      `/api/inventory?id=${item._id}`,
      { updatedAt: item.updatedAt, quantity: 100_001 }
    );
    const editTooDear = await store.call(
      'PUT',
      `/api/inventory?id=${item._id}`,
      { updatedAt: item.updatedAt, purchasePrice: 100_000_000 }
    );

    expect(
      [tooDear, tooMany, editTooMany, editTooDear].map((r) => [
        r.status,
        r.body.message,
      ])
    ).toEqual([
      [400, PRICE_MESSAGE],
      [400, STOCK_MESSAGE],
      [400, STOCK_MESSAGE],
      [400, PRICE_MESSAGE],
    ]);
  });

  it('refuses a stock change above the limit', async () => {
    const response = await store.changeStock(item._id, 100_001);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(QUANTITY_MESSAGE);
  });

  it('refuses a stock change that would leave more than 1,00,000 in stock', async () => {
    expect((await store.changeStock(item._id, 99_000)).status).toBe(200);

    const overStock = await store.changeStock(item._id, 0.001);

    expect(overStock.status).toBe(400);
    expect(overStock.body.message).toBe('Stock can be at most 1,00,000.');
    expect(await store.getStock(item._id)).toBe(100_000);
    expect((await store.changeStock(item._id, -100_000)).status).toBe(200);
  });
});

describe('the migration routes', () => {
  it('refuse a request without a sign-in token', async () => {
    for (const path of [
      '/api/migrate/store-data',
      '/api/migrate/clone-inventory',
    ]) {
      const response = await setup.app.request('POST', path);
      expect(response.status).toBe(401);
    }
  });
});
