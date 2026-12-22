import { generateCustomerId } from '@/lib/generateCustomerId';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createStoreClient, setUpTestApp } from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;

beforeAll(async () => {
  setup = await setUpTestApp();
});

afterAll(async () => {
  await setup.tearDown();
});

describe('creating a customer', () => {
  it('fills a missing customer ID with the same ID the web makes', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = {
      name: 'Ravi',
      companyName: 'Ravi Granites',
      contactDetails: { phone: '9876543210', email: null, address: null },
    };

    const response = await store.call('POST', '/api/customers', customer);

    expect(response.status).toBe(201);
    expect(response.body.data.customerID).toBe(
      await generateCustomerId('Ravi', '9876543210', 'Ravi Granites')
    );
  });

  it('keeps a customer ID the caller sent', async () => {
    const store = createStoreClient(setup.app, setup.token);

    const response = await store.call('POST', '/api/customers', {
      customerID: 'WEB123',
      name: 'Sita',
      companyName: 'Sita Quarries',
      contactDetails: { phone: '9000000001' },
    });

    expect(response.status).toBe(201);
    expect(response.body.data.customerID).toBe('WEB123');
  });
});

describe('searching customers', () => {
  const names = (response: { body: any }) =>
    response.body.data.customers.map((customer: any) => customer.name).sort();

  it('matches only customers that have every typed word, on the web list and the app list', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const people = [
      ['Mahesh Constructions Pvt 23', 'Mahesh Constructions', '9000000023'],
      ['Mahesh Kumar', 'Kumar Borewells', '9000000101'],
      ['Ramesh 23', 'Ramesh Rigs', '9000000102'],
      ['Suresh', 'Constructions Pvt Ltd', '9876500001'],
      ['Ravi 238', 'Ravi Drills', '9000010237'],
      ['Mahesh Constructions Pvt 239', 'Mahesh Constructions', '9000000239'],
    ];
    for (const [name, companyName, phone] of people) {
      const response = await store.call('POST', '/api/customers', {
        name,
        companyName,
        contactDetails: { phone },
      });
      expect(response.status).toBe(201);
    }
    const search = (text: string, app = false) =>
      store.call(
        'GET',
        `/api/customers?search=${encodeURIComponent(text)}${
          app ? '&withDues=true&filter=all' : ''
        }`
      );

    for (const app of [false, true]) {
      expect(names(await search('Mahesh Constructions Pvt 23', app))).toEqual([
        'Mahesh Constructions Pvt 23',
        'Mahesh Constructions Pvt 239',
      ]);
      expect(names(await search('suresh pvt', app))).toEqual(['Suresh']);
      expect(names(await search('mahesh', app))).toEqual([
        'Mahesh Constructions Pvt 23',
        'Mahesh Constructions Pvt 239',
        'Mahesh Kumar',
      ]);
      expect(names(await search('98765 00001', app))).toEqual(['Suresh']);
      expect(names(await search('+91 98765 00001', app))).toEqual(['Suresh']);
    }

    const firstOnWebPage = await store.call(
      'GET',
      `/api/customers?limit=1&search=${encodeURIComponent(
        'mahesh constructions pvt 23'
      )}`
    );
    expect(names(firstOnWebPage)).toEqual(['Mahesh Constructions Pvt 23']);
  });
});

describe('the web customer list', () => {
  it('gives each customer what they owe on active bills', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const addCustomer = async (name: string, phone: string) => {
      const response = await store.call('POST', '/api/customers', {
        name,
        companyName: `${name} Drills`,
        contactDetails: { phone },
      });
      expect(response.status).toBe(201);
      return response.body.data;
    };
    const owing = await addCustomer('Dues Owing', '9000000801');
    const settled = await addCustomer('Dues Settled', '9000000802');
    const item = await store.addItem({ sellingPrice: 1000 });
    for (const [customer, paid] of [
      [owing, 250.5],
      [owing, 0],
      [settled, 1000],
    ] as const) {
      const response = await store.call(
        'POST',
        '/api/sales',
        store.invoiceBody(customer, [{ item, quantity: 1 }], {
          customerPaid: paid,
        })
      );
      expect(response.status).toBe(201);
    }

    const response = await store.call('GET', '/api/customers?search=dues');

    const dueByName = Object.fromEntries(
      response.body.data.customers.map((customer: any) => [
        customer.name,
        customer.dueAmount,
      ])
    );
    expect(dueByName).toEqual({ 'Dues Owing': 1749.5, 'Dues Settled': 0 });
  });
});
