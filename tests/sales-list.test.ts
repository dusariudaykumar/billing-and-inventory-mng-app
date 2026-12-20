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

describe('searching bills by a phone typed with spaces or dashes', () => {
  beforeEach(async () => {
    const invoiceDate = '2026-12-19T10:00:00+05:30';
    const balaji = await addCustomer({
      name: 'Balaji Rocks',
      companyName: 'Balaji Granites',
      phone: '98765 99001',
    });
    await addBill(balaji, { invoiceNumber: '#0028', amount: 100, invoiceDate });
    // Numbers that share one part of Balaji's number, not the whole of it.
    const others = [
      ['Mohan', '98765 12345', '#0031'],
      ['Kiran', '90000 99001', '#0032'],
      ['Arjun', '+91 98765 43210', '#0033'],
    ];
    for (const [name, phone, invoiceNumber] of others) {
      const other = await addCustomer({ name, companyName: 'Other', phone });
      await addBill(other, { invoiceNumber, amount: 100, invoiceDate });
    }
  });

  it.each([
    ['98765 99001', ['#0028']],
    ['9876599001', ['#0028']],
    ['98765-99001', ['#0028']],
    ['+91 98765 99001', ['#0028']],
    ['balaji', ['#0028']],
    ['#0028', ['#0028']],
  ])('"%s" finds only the bills it names', async (search, expected) => {
    const data = await listSales(`search=${encodeURIComponent(search)}`);

    expect(invoiceNumbersOf(data)).toEqual(expected);
  });
});

describe('listing bills by invoice date', () => {
  beforeEach(async () => {
    const customer = await addCustomer({
      name: 'Ravi Kumar',
      companyName: 'Ganga Quarry',
      phone: '98765 43210',
    });
    const bills = [
      ['D2-noon', 300, '2026-12-19T12:00:00+05:30'],
      ['D2-morning', 200, '2026-12-19T09:00:00+05:30'],
      // 20:00 UTC on 18 December is already 19 December in India.
      ['D2-night', 100, '2026-12-18T20:00:00Z'],
      ['D1-evening', 70.1, '2026-12-18T18:00:00+05:30'],
      ['D1-morning', 50.2, '2026-12-18T10:00:00+05:30'],
    ] as const;
    for (const [invoiceNumber, amount, invoiceDate] of bills) {
      await addBill(customer, { invoiceNumber, amount, invoiceDate });
    }
    const deleted = await addBill(customer, {
      invoiceNumber: 'D2-deleted',
      amount: 999,
      invoiceDate: '2026-12-19T11:00:00+05:30',
    });
    expect(
      (await store.call('DELETE', `/api/sales?id=${deleted._id}`)).status
    ).toBe(200);
  });

  const DAY_2 = { day: '2026-12-19', totalAmount: 600, billCount: 3 };
  const DAY_1 = { day: '2026-12-18', totalAmount: 120.3, billCount: 2 };

  it('pages newest first and totals each day on the page, also when the day spans two pages', async () => {
    const pages = await Promise.all(
      [1, 2, 3].map((page) =>
        listSales(`sort=invoiceDate&limit=2&page=${page}`)
      )
    );

    expect(pages.map(invoiceNumbersOf)).toEqual([
      ['D2-noon', 'D2-morning'],
      ['D2-night', 'D1-evening'],
      ['D1-morning'],
    ]);
    expect(pages.map((page) => page.dayTotals)).toEqual([
      [DAY_2],
      [DAY_2, DAY_1],
      [DAY_1],
    ]);
  });

  it('never repeats or skips a bill when many share one invoice date', async () => {
    const customer = await addCustomer({
      name: 'Same Day',
      companyName: 'Quarry',
      phone: '90000 00000',
    });
    const sameDate = '2026-12-20T00:00:00+05:30';
    const ids: string[] = [];
    for (const number of [1, 2, 3, 4, 5]) {
      const bill = await addBill(customer, {
        invoiceNumber: `SAME-${number}`,
        amount: 10,
        invoiceDate: sameDate,
      });
      ids.push(bill._id);
    }

    const pages = await Promise.all(
      [1, 2, 3].map((page) =>
        listSales(`sort=invoiceDate&limit=2&page=${page}`)
      )
    );

    const listed = pages.flatMap((page) =>
      page.sales.map((sale: { _id: string }) => sale._id)
    );
    expect(listed.slice(0, 5)).toEqual([...ids].reverse());
    expect(pages[2].sales[1].invoiceNumber).toBe('D2-noon');
    expect(pages[0].dayTotals).toEqual([
      { day: '2026-12-20', totalAmount: 50, billCount: 5 },
    ]);
  });

  it('combines a search with the date order, and totals the whole day', async () => {
    const other = await addCustomer({
      name: 'Suresh',
      companyName: 'Hill Stones',
      phone: '91234-56789',
    });
    await addBill(other, {
      invoiceNumber: 'D2-suresh',
      amount: 1000,
      invoiceDate: '2026-12-19T15:00:00+05:30',
    });

    const data = await listSales('sort=invoiceDate&search=Suresh');

    expect(invoiceNumbersOf(data)).toEqual(['D2-suresh']);
    expect(data.dayTotals).toEqual([
      { day: '2026-12-19', totalAmount: 1600, billCount: 4 },
    ]);
  });

  it('keeps the default order and leaves out day totals without the option', async () => {
    const data = await listSales('limit=10');

    expect(invoiceNumbersOf(data)[0]).toBe('D1-morning');
    expect(data.dayTotals).toBeUndefined();
  });

  it('refuses an unknown sort', async () => {
    const response = await store.call('GET', '/api/sales?sort=amount');

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      'sort must be invoiceDate, or left out for the newest bills first.'
    );
  });
});
