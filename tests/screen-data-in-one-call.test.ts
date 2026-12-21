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

const addCustomer = async (
  companyName: string,
  phone: string,
  client = store
) => {
  const response = await client.call('POST', '/api/customers', {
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
  invoiceNumber: string,
  client = store
) => {
  const item = await client.addItem({ sellingPrice: total });
  const response = await client.call(
    'POST',
    '/api/sales',
    client.invoiceBody(customer, [{ item, quantity: 1 }], {
      invoiceNumber,
      customerPaid: paid,
    })
  );
  expect(response.status).toBe(201);
  return response.body.data;
};

describe('recent customers with their dues, for the new bill', () => {
  it('lists customers by their last saved bill, newest first, with what each owes', async () => {
    const ravi = await addCustomer('Ravi Borewells', '9876543210');
    const sita = await addCustomer('Sita Quarries', '9000000002');
    await addCustomer('Gopal Drilling', '9000000003');
    await addBill(ravi, 1000, 400, '1');
    await addBill(sita, 800, 800, '2');
    await addBill(ravi, 500, 0, '3');

    const response = await store.call(
      'GET',
      '/api/customers?withDues=true&filter=recent&limit=5'
    );

    expect(response.status).toBe(200);
    const { customers, totalResults } = response.body.data;
    expect(totalResults).toBe(2);
    expect(
      customers.map((customer: { companyName: string; dueAmount: number }) => [
        customer.companyName,
        customer.dueAmount,
      ])
    ).toEqual([
      ['Ravi Borewells', 1100],
      ['Sita Quarries', 0],
    ]);
  });

  it('leaves out deleted customers and keeps the page full', async () => {
    const gone = await addCustomer('Closed Works', '9000000004');
    const kept = await addCustomer('Open Works', '9000000005');
    await addBill(kept, 300, 300, '1');
    await addBill(gone, 700, 700, '2');
    await Customer.updateOne({ _id: gone._id }, { $set: { isActive: false } });

    const response = await store.call(
      'GET',
      '/api/customers?withDues=true&filter=recent&limit=1'
    );

    expect(response.status).toBe(200);
    expect(response.body.data.customers).toHaveLength(1);
    expect(response.body.data.customers[0].companyName).toBe('Open Works');
  });
});

describe('the whole stock of a store in one call', () => {
  it('returns every active item, more than one page, newest first', async () => {
    const items = [];
    for (let index = 0; index < 105; index++) {
      items.push(await store.addItem({ name: `Bit ${index}` }));
    }
    await store.call('DELETE', `/api/inventory?id=${items[0]._id}`);

    const response = await store.call('GET', '/api/inventory?all=true');

    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.items).toHaveLength(104);
    expect(data.totalResults).toBe(104);
    expect(data.totalPages).toBe(1);
    expect(data.items[0].name).toBe('Bit 104');
  });
});

describe('a bill with its customer dues in one call', () => {
  it('returns the bill as before, plus the unpaid bills of its customer', async () => {
    const ravi = await addCustomer('Ravi Borewells', '9876543210');
    const first = await addBill(ravi, 1000, 400, '1');
    const second = await addBill(ravi, 500, 0, '2');

    const plain = await store.call('GET', `/api/sales?id=${second._id}`);
    const response = await store.call(
      'GET',
      `/api/sales?id=${second._id}&withCustomerDues=true`
    );

    expect(response.status).toBe(200);
    const { customerDues, ...bill } = response.body.data;
    expect(bill).toEqual(plain.body.data);
    expect(bill.customerId.companyName).toBe('Ravi Borewells');
    expect(customerDues.stats).toEqual({
      totalInvoiceAmount: 1500,
      totalDueAmount: 1100,
      invoiceCount: 2,
    });
    expect(
      customerDues.invoices.map((invoice: { id: string }) => invoice.id)
    ).toEqual(expect.arrayContaining([first._id, second._id]));
  });

  it('answers 404 for a bill of another store', async () => {
    const ravi = await addCustomer('Ravi Borewells', '9876543210');
    const bill = await addBill(ravi, 1000, 0, '1');
    const other = createStoreClient(setup.app, setup.token);

    const response = await other.call(
      'GET',
      `/api/sales?id=${bill._id}&withCustomerDues=true`
    );

    expect(response.status).toBe(404);
  });
});

describe('the reply to a new bill', () => {
  it('carries the customer and the new stock count of each item on the bill', async () => {
    const ravi = await addCustomer('Ravi Borewells', '9876543210');
    const item = await store.addItem({ quantity: 10 });
    const body = {
      ...store.invoiceBody(ravi, [{ item, quantity: 3 }]),
      clientRequestId: 'phone-request-1',
    };

    const created = await store.call('POST', '/api/sales', body);
    const repeated = await store.call('POST', '/api/sales', body);

    expect(created.status).toBe(201);
    expect(created.body.data.customerId).toBe(ravi._id);
    expect(created.body.data.customer.companyName).toBe('Ravi Borewells');
    expect(created.body.data.customerDues.stats.totalDueAmount).toBe(150);
    expect(
      created.body.data.stockAfterSave.map(
        (stock: { _id: string; quantity: number }) => [
          stock._id,
          stock.quantity,
        ]
      )
    ).toEqual([[item._id, 7]]);
    expect(repeated.status).toBe(200);
    expect(repeated.body.data._id).toBe(created.body.data._id);
    expect(repeated.body.data.stockAfterSave[0].quantity).toBe(7);
  });
});

describe('searching bills by customer', () => {
  it('finds only bills of this store when another store has a customer with the same name', async () => {
    const other = createStoreClient(setup.app, setup.token);
    const ours = await addCustomer('Ravi Borewells', '9876543210');
    const theirs = await addCustomer('Ravi Borewells', '9876543210', other);
    await addBill(ours, 1000, 0, '1');
    await addBill(theirs, 2000, 0, '2', other);

    const response = await store.call('GET', '/api/sales?search=Ravi');

    expect(response.status).toBe(200);
    expect(
      response.body.data.sales.map(
        (sale: { invoiceNumber: string }) => sale.invoiceNumber
      )
    ).toEqual(['1']);
  });
});
