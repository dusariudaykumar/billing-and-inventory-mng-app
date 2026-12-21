import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  setUpTestApp,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;
let store: StoreClient;

beforeAll(async () => {
  setup = await setUpTestApp();
});

afterAll(async () => {
  await setup.tearDown();
});

beforeEach(() => {
  store = createStoreClient(setup.app, setup.token);
});

describe('recent bills on the dashboard', () => {
  it('names the business and the contact person of each bill', async () => {
    const customer = await store.call('POST', '/api/customers', {
      name: 'Balaji Naidu',
      companyName: 'Balaji Borewells',
      contactDetails: { phone: '9876500030' },
    });
    expect(customer.status).toBe(201);
    const item = await store.addItem({ sellingPrice: 5740, quantity: 10 });
    const bill = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer.body.data, [{ item, quantity: 1 }], {
        invoiceNumber: '#0030',
        invoiceDate: '2026-12-20T10:00:00+05:30',
      })
    );
    expect(bill.status).toBe(201);

    const response = await store.call('GET', '/api/dashboard');

    expect(response.status).toBe(200);
    expect(response.body.data.recentSales[0].customerInfo).toEqual({
      name: 'Balaji Naidu',
      companyName: 'Balaji Borewells',
    });
  });
});

describe('monthly sales on the dashboard', () => {
  it('counts each bill in its India month', async () => {
    const year = Number(
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
        .format(new Date())
        .slice(0, 4)
    );
    const customer = await store.call('POST', '/api/customers', {
      name: 'Srinivas Rao',
      companyName: 'Srinivas Rao',
      contactDetails: { phone: '9876500031' },
    });
    expect(customer.status).toBe(201);
    const item = await store.addItem({ sellingPrice: 1000, quantity: 10 });
    for (const [invoiceNumber, invoiceDate] of [
      ['#0001', `${year}-01-01T00:30:00+05:30`],
      ['#0002', `${year}-03-01T00:30:00+05:30`],
    ]) {
      const bill = await store.call(
        'POST',
        '/api/sales',
        store.invoiceBody(customer.body.data, [{ item, quantity: 1 }], {
          invoiceNumber,
          invoiceDate,
        })
      );
      expect(bill.status).toBe(201);
    }

    const response = await store.call('GET', '/api/dashboard');

    const months = response.body.data.monthlySalesData;
    expect(months[0]).toMatchObject({ month: 'Jan', sales: 1, revenue: 1000 });
    expect(months[1]).toMatchObject({ month: 'Feb', sales: 0 });
    expect(months[2]).toMatchObject({ month: 'Mar', sales: 1, revenue: 1000 });
  });
});

describe('customers with outstanding payments on the dashboard', () => {
  it('shows five customers who owe, without deleted ones, equal dues by name', async () => {
    const item = await store.addItem({ sellingPrice: 1000, quantity: 100 });
    const owing = [
      ['Deleted Top', 9],
      ['Zara', 5],
      ['Anil', 5],
      ['Mohan', 5],
      ['Bala', 3],
      ['Chandra', 2],
      ['Last', 1],
    ] as const;
    for (const [name, quantity] of owing) {
      const customer = await store.call('POST', '/api/customers', {
        name,
        companyName: `${name} Borewells`,
        contactDetails: { phone: '9876500040' },
      });
      expect(customer.status).toBe(201);
      const bill = await store.call(
        'POST',
        '/api/sales',
        store.invoiceBody(customer.body.data, [{ item, quantity }])
      );
      expect(bill.status).toBe(201);
    }
    const Customer = (await import('@/models/customers/customer.model'))
      .default;
    // Deleting a customer who owes is refused now; older data can still hold one.
    await Customer.updateOne({ name: 'Deleted Top' }, { isActive: false });

    const response = await store.call('GET', '/api/dashboard');

    expect(
      response.body.data.customersWithDues.map((row: any) => row.name)
    ).toEqual(['Anil', 'Mohan', 'Zara', 'Bala', 'Chandra']);
  });
});
