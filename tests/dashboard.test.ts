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
