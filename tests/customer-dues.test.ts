import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import Customer from '@/models/customers/customer.model';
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

const addCustomer = async (companyName: string, phone: string) => {
  const response = await store.call('POST', '/api/customers', {
    name: `Owner of ${companyName}`,
    companyName,
    contactDetails: { phone, email: null, address: null },
  });
  expect(response.status).toBe(201);
  return response.body.data;
};

const addBill = async (
  customer: { _id: string },
  total: number,
  paid: number,
  invoiceDate: string,
  lineCount = 1
) => {
  const lines = [];
  for (let line = 0; line < lineCount; line++) {
    const item = await store.addItem({ sellingPrice: total / lineCount });
    lines.push({ item, quantity: 1 });
  }
  const response = await store.call(
    'POST',
    '/api/sales',
    store.invoiceBody(customer, lines, { invoiceDate, customerPaid: paid })
  );
  expect(response.status).toBe(201);
  return response.body.data;
};

/** Old data: customers deleted while they still owed, before the server refused that. */
const deleteBeforeTheOwingRule = (customer: { _id: string }) =>
  Customer.updateOne({ _id: customer._id }, { $set: { isActive: false } });

/** Ravi owes on two bills, Sita paid everything, Gopal has no bills, and a deleted customer still owes. */
const addShop = async () => {
  const ravi = await addCustomer('Ravi Borewells', '9876543210');
  const sita = await addCustomer('Sita Quarries', '9000000002');
  const gopal = await addCustomer('Gopal Drilling', '9000000003');
  const gone = await addCustomer('Closed Works', '9000000004');
  await addBill(ravi, 1000, 400, '2026-12-02T10:00:00.000Z');
  await addBill(ravi, 500, 0, '2026-12-18T10:00:00.000Z');
  await addBill(ravi, 300, 300, '2026-12-19T10:00:00.000Z');
  await addBill(sita, 800, 800, '2026-11-21T10:00:00.000Z');
  await addBill(gone, 700, 0, '2026-12-01T10:00:00.000Z');
  await deleteBeforeTheOwingRule(gone);
  return { ravi, sita, gopal };
};

describe('listing customers with their dues', () => {
  it('lists only customers who owe money, largest due first, with counts for both filters', async () => {
    const big = await addCustomer('Big Rigs', '9000000005');
    const { ravi } = await addShop();
    await addBill(big, 5000, 1000, '2026-12-10T10:00:00.000Z');

    const response = await store.call(
      'GET',
      '/api/customers?withDues=true&filter=due&limit=10'
    );

    expect(response.status).toBe(200);
    const { customers, summary, totalResults } = response.body.data;
    expect(customers.map((row: any) => row.companyName)).toEqual([
      'Big Rigs',
      'Ravi Borewells',
    ]);
    expect(customers[1]).toMatchObject({
      _id: ravi._id,
      dueAmount: 1100,
      dueBills: 2,
      bills: 3,
      lastBillDate: '2026-12-19T10:00:00.000Z',
    });
    expect(totalResults).toBe(2);
    expect(summary).toEqual({
      owing: 2,
      all: 4,
      totalDue: 5800,
      deletedCustomersDue: 700,
    });
  });

  it('lists every active customer by name, with no dues for those who paid or never bought', async () => {
    await addShop();

    const response = await store.call(
      'GET',
      '/api/customers?withDues=true&filter=all&limit=2&page=2'
    );

    expect(response.status).toBe(200);
    const { customers, totalResults, totalPages, summary } = response.body.data;
    expect(totalResults).toBe(3);
    expect(totalPages).toBe(2);
    expect(customers).toHaveLength(1);
    expect(customers[0]).toMatchObject({
      companyName: 'Sita Quarries',
      dueAmount: 0,
      dueBills: 0,
      bills: 1,
      lastBillDate: '2026-11-21T10:00:00.000Z',
    });
    expect(summary).toEqual({
      owing: 1,
      all: 3,
      totalDue: 1800,
      deletedCustomersDue: 700,
    });

    const first = await store.call(
      'GET',
      '/api/customers?withDues=true&filter=all&limit=2'
    );
    expect(first.body.data.customers).toMatchObject([
      {
        companyName: 'Gopal Drilling',
        dueAmount: 0,
        bills: 0,
        lastBillDate: null,
      },
      { companyName: 'Ravi Borewells', dueAmount: 1100 },
    ]);
  });

  it('pages the customers who owe money', async () => {
    await addShop();
    const sita = await addCustomer('Small Dues', '9000000006');
    await addBill(sita, 50, 0, '2026-12-05T10:00:00.000Z');

    const response = await store.call(
      'GET',
      '/api/customers?withDues=true&filter=due&limit=1&page=2'
    );

    expect(response.body.data).toMatchObject({
      totalResults: 2,
      totalPages: 2,
      currentPage: 2,
      customers: [{ companyName: 'Small Dues', dueAmount: 50 }],
    });
  });

  it('finds a customer by phone number', async () => {
    await addShop();

    const response = await store.call(
      'GET',
      '/api/customers?withDues=true&filter=all&search=98765'
    );

    expect(
      response.body.data.customers.map((row: any) => row.companyName)
    ).toEqual(['Ravi Borewells']);
    expect(response.body.data.summary).toEqual({
      owing: 1,
      all: 3,
      totalDue: 1800,
      deletedCustomersDue: 700,
    });
  });

  it('refuses an unknown filter', async () => {
    const response = await store.call(
      'GET',
      '/api/customers?withDues=true&filter=late'
    );

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('filter must be "due" or "all".');
  });

  it.each([
    ['limit=0', 'limit must be a whole number from 1 to 100.'],
    ['limit=abc', 'limit must be a whole number from 1 to 100.'],
    ['limit=-5', 'limit must be a whole number from 1 to 100.'],
    ['limit=101', 'limit must be a whole number from 1 to 100.'],
    ['limit=2.5', 'limit must be a whole number from 1 to 100.'],
    ['page=0', 'page must be a whole number of 1 or more.'],
    ['page=-1', 'page must be a whole number of 1 or more.'],
    ['page=abc', 'page must be a whole number of 1 or more.'],
  ])('refuses %s with a sentence', async (paging, message) => {
    const response = await store.call(
      'GET',
      `/api/customers?withDues=true&filter=all&${paging}`
    );

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(message);
  });
});

describe('searching customers by phone', () => {
  const companiesFound = async (search: string, withDues: boolean) => {
    const query = `search=${encodeURIComponent(search)}`;
    const response = await store.call(
      'GET',
      withDues
        ? `/api/customers?withDues=true&filter=all&${query}`
        : `/api/customers?${query}`
    );
    expect(response.status).toBe(200);
    return response.body.data.customers
      .map((row: any) => row.companyName)
      .sort();
  };

  beforeEach(async () => {
    await addCustomer('Durga Drilling', '98765 30303');
    await addCustomer('Lakshmi Rigs', '98765 11111');
    await addCustomer('Anand Rigs', '98765-22222');
  });

  it.each(['9876530303', '98765 30303', '98765-30303', '+91 98765 30303'])(
    'finds only the customer whose whole phone is "%s"',
    async (search) => {
      expect(await companiesFound(search, true)).toEqual(['Durga Drilling']);
      expect(await companiesFound(search, false)).toEqual(['Durga Drilling']);
    }
  );

  it('still finds customers by name and business name', async () => {
    expect(await companiesFound('Durga', true)).toEqual(['Durga Drilling']);
    expect(await companiesFound('Rigs', false)).toEqual([
      'Anand Rigs',
      'Lakshmi Rigs',
    ]);
  });
});

describe('the dashboard', () => {
  it('counts the active customers who owe money', async () => {
    await addShop();

    const response = await store.call('GET', '/api/dashboard');

    expect(response.status).toBe(200);
    expect(response.body.data.stats.customersWithDuesCount).toBe(1);
  });
});

describe('the total to collect', () => {
  const totals = async () => {
    const [dashboard, customers] = await Promise.all([
      store.call('GET', '/api/dashboard'),
      store.call('GET', '/api/customers?withDues=true&filter=due'),
    ]);
    expect(dashboard.status).toBe(200);
    expect(customers.status).toBe(200);
    return {
      home: {
        totalDue: dashboard.body.data.stats.totalDue,
        owing: dashboard.body.data.stats.customersWithDuesCount,
      },
      customers: customers.body.data.summary,
    };
  };

  it('stays the same on Home and Customers when a customer who owes was deleted', async () => {
    const ravi = await addCustomer('Ravi Borewells', '9876543210');
    const sita = await addCustomer('Sita Quarries', '9000000002');
    await addBill(ravi, 1000, 400, '2026-12-02T10:00:00.000Z');
    await addBill(sita, 800, 0, '2026-12-03T10:00:00.000Z');
    expect(await totals()).toEqual({
      home: { totalDue: 1400, owing: 2 },
      customers: { owing: 2, all: 2, totalDue: 1400, deletedCustomersDue: 0 },
    });

    await deleteBeforeTheOwingRule(sita);

    expect(await totals()).toEqual({
      home: { totalDue: 1400, owing: 1 },
      customers: { owing: 1, all: 1, totalDue: 1400, deletedCustomersDue: 800 },
    });
  });
});

describe('deleting a customer', () => {
  const remove = (customer: { _id: string }) =>
    store.call('DELETE', `/api/customers?id=${customer._id}`);
  const isActive = async (customer: { _id: string }) =>
    (await Customer.findById(customer._id).lean())?.isActive;
  const payAll = async (bill: { _id: string; dueAmount: number }) => {
    const paid = await store.call('PATCH', `/api/sales?id=${bill._id}`, {
      amount: bill.dueAmount,
      paymentMethod: 'UPI',
      clientRequestId: new Customer()._id.toString(),
    });
    expect(paid.status).toBe(200);
  };

  it('refuses a customer who owes, with the amount and the bills', async () => {
    const ravi = await addCustomer('Ravi Borewells', '9876543210');
    await addBill(ravi, 1000, 400, '2026-12-02T10:00:00.000Z');
    await addBill(ravi, 500, 0, '2026-12-18T10:00:00.000Z');
    await addBill(ravi, 300, 300, '2026-12-19T10:00:00.000Z');

    const response = await remove(ravi);

    expect(response.status).toBe(409);
    expect(response.body.message).toBe(
      'This customer owes ₹1,100 on 2 bills. Clear the dues before you delete the customer.'
    );
    expect(await isActive(ravi)).toBe(true);
  });

  it('says "1 bill" for a customer who owes on one bill', async () => {
    const sita = await addCustomer('Sita Quarries', '9000000002');
    await addBill(sita, 850.5, 0, '2026-12-02T10:00:00.000Z');

    const response = await remove(sita);

    expect(response.status).toBe(409);
    expect(response.body.message).toBe(
      'This customer owes ₹850.50 on 1 bill. Clear the dues before you delete the customer.'
    );
  });

  it('deletes the customer once every due is paid', async () => {
    const ravi = await addCustomer('Ravi Borewells', '9876543210');
    const first = await addBill(ravi, 1000, 400, '2026-12-02T10:00:00.000Z');
    const second = await addBill(ravi, 500, 0, '2026-12-18T10:00:00.000Z');
    expect((await remove(ravi)).status).toBe(409);

    await payAll(first);
    await payAll(second);

    expect((await remove(ravi)).status).toBe(200);
    expect(await isActive(ravi)).toBe(false);
  });

  it('deletes a customer whose bills are all paid', async () => {
    const sita = await addCustomer('Sita Quarries', '9000000002');
    await addBill(sita, 800, 800, '2026-11-21T10:00:00.000Z');

    expect((await remove(sita)).status).toBe(200);
    expect(await isActive(sita)).toBe(false);
  });
});

describe('customer details', () => {
  it('lists the last ten paid bills, newest first, with their item counts', async () => {
    const customer = await addCustomer('Paid Up', '9000000007');
    for (let day = 1; day <= 11; day++) {
      await addBill(
        customer,
        100,
        100,
        `2026-11-${String(day).padStart(2, '0')}T10:00:00.000Z`,
        day === 11 ? 4 : 1
      );
    }
    await addBill(customer, 100, 0, '2026-11-20T10:00:00.000Z');

    const response = await store.call(
      'GET',
      `/api/customers?id=${customer._id}`
    );

    expect(response.status).toBe(200);
    const { paidSales, stats } = response.body.data;
    expect(paidSales).toHaveLength(10);
    expect(paidSales[0]).toMatchObject({
      date: '2026-11-11T10:00:00.000Z',
      amount: 100,
      itemCount: 4,
    });
    expect(paidSales[9].date).toBe('2026-11-02T10:00:00.000Z');
    expect(stats).toMatchObject({
      totalBusiness: 1200,
      totalPaid: 1100,
      dueAmount: 100,
      totalInvoices: 12,
    });
  });
});
