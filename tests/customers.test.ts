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
