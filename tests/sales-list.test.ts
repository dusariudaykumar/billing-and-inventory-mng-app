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

const addCustomer = async (details: {
  name: string;
  companyName: string;
  phone: string;
}) => {
  const response = await store.call('POST', '/api/customers', {
    name: details.name,
    companyName: details.companyName,
    contactDetails: { phone: details.phone },
  });
  expect(response.status).toBe(201);
  return response.body.data;
};

const addBill = async (
  customer: { _id: string },
  {
    invoiceNumber,
    amount,
    invoiceDate,
  }: { invoiceNumber: string; amount: number; invoiceDate: string }
) => {
  const item = await store.addItem({ sellingPrice: amount, quantity: 100 });
  const response = await store.call(
    'POST',
    '/api/sales',
    store.invoiceBody(customer, [{ item, quantity: 1 }], {
      invoiceNumber,
      invoiceDate,
    })
  );
  expect(response.status).toBe(201);
  return response.body.data;
};

const listSales = async (query: string) => {
  const response = await store.call('GET', `/api/sales?${query}`);
  expect(response.status).toBe(200);
  return response.body.data;
};

const invoiceNumbersOf = (data: { sales: { invoiceNumber: string }[] }) =>
  data.sales.map((sale) => sale.invoiceNumber);

describe('searching bills', () => {
  beforeEach(async () => {
    const ravi = await addCustomer({
      name: 'Ravi Kumar',
      companyName: 'Ganga Quarry',
      phone: '98765 43210',
    });
    const suresh = await addCustomer({
      name: 'Suresh',
      companyName: 'Hill Stones',
      phone: '91234-56789',
    });
    const invoiceDate = '2026-12-19T10:00:00+05:30';
    await addBill(ravi, { invoiceNumber: 'INV-501', amount: 100, invoiceDate });
    await addBill(suresh, {
      invoiceNumber: 'INV-777',
      amount: 100,
      invoiceDate,
    });
  });

  it.each([
    ['the customer name', 'Ravi', ['INV-501']],
    ['the company name', 'Hill', ['INV-777']],
    ['the invoice number', 'INV-777', ['INV-777']],
    [
      'a phone stored with a space, typed as digits only',
      '9876543210',
      ['INV-501'],
    ],
    [
      'a phone stored with a dash, typed as digits only',
      '9123456789',
      ['INV-777'],
    ],
    ['text with regular expression characters', 'Ravi (.*', ['INV-501']],
  ])('finds a bill by %s', async (_case, search, expected) => {
    const data = await listSales(`search=${encodeURIComponent(search)}`);

    expect(invoiceNumbersOf(data)).toEqual(expected);
  });
});
