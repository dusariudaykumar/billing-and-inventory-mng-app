import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createStoreClient, setUpTestApp } from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;

beforeAll(async () => {
  setup = await setUpTestApp();
});
afterAll(async () => {
  await setup.tearDown();
});

const ROUNDS = 20;

const countActiveBills = async (storeId: string, invoiceNumber: string) => {
  const Sales = (await import('@/models/sales/sales.modal')).default;
  return Sales.countDocuments({
    storeId: new mongoose.Types.ObjectId(storeId),
    isActive: true,
    invoiceNumber,
  });
};

describe('VX-1 two clients save the same bill number at the same time', () => {
  it('different stock items, two phones (two request keys)', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = await store.addCustomer();
    const itemA = await store.addItem({ quantity: 1000 });
    const itemB = await store.addItem({ quantity: 1000 });
    const rows: string[] = [];
    let duplicateRounds = 0;
    for (let round = 0; round < ROUNDS; round++) {
      const invoiceNumber = String(5000 + round);
      const [a, b] = await Promise.all([
        store.call(
          'POST',
          '/api/sales',
          store.invoiceBody(customer, [{ item: itemA, quantity: 1 }], {
            invoiceNumber,
            clientRequestId: `phone-a-${round}`,
          })
        ),
        store.call(
          'POST',
          '/api/sales',
          store.invoiceBody(customer, [{ item: itemB, quantity: 1 }], {
            invoiceNumber,
            clientRequestId: `phone-b-${round}`,
          })
        ),
      ]);
      const saved = await countActiveBills(store.storeId, invoiceNumber);
      if (saved > 1) duplicateRounds++;
      rows.push(`${invoiceNumber}: ${a.status}/${b.status} saved=${saved}`);
    }
    console.log(
      `[VX-1a] different items, two keys: ${duplicateRounds}/${ROUNDS} rounds saved two bills with one number\n` +
        rows.join('\n')
    );
    expect(duplicateRounds).toBe(0);
  });

  it('service-only bills from the website (no request key)', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = await store.addCustomer();
    const serviceBill = (invoiceNumber: string, name: string) => ({
      invoiceNumber,
      invoiceDate: new Date().toISOString(),
      customerId: customer._id,
      items: [
        {
          itemId: 'custom-1',
          name,
          quantity: 1,
          sellingPrice: 100,
          amount: 100,
          discount: 0,
          units: 'Piece',
          isCustomService: true,
        },
      ],
      totalAmount: 100,
      customerPaid: 0,
      dueAmount: 100,
      discount: 0,
      status: 'Unpaid',
      paymentMethod: 'Cash',
      notes: '',
    });
    const rows: string[] = [];
    let duplicateRounds = 0;
    for (let round = 0; round < ROUNDS; round++) {
      const invoiceNumber = String(7000 + round);
      const [a, b] = await Promise.all([
        store.call('POST', '/api/sales', serviceBill(invoiceNumber, 'Repair')),
        store.call('POST', '/api/sales', serviceBill(invoiceNumber, 'Repair')),
      ]);
      const saved = await countActiveBills(store.storeId, invoiceNumber);
      if (saved > 1) duplicateRounds++;
      rows.push(`${invoiceNumber}: ${a.status}/${b.status} saved=${saved}`);
    }
    console.log(
      `[VX-1b] website double save of a service bill: ${duplicateRounds}/${ROUNDS} rounds saved two bills with one number\n` +
        rows.join('\n')
    );
    expect(duplicateRounds).toBe(0);
  });

  it('same stock item, two phones (control: the stock write serialises them)', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 1000 });
    let duplicateRounds = 0;
    const rows: string[] = [];
    for (let round = 0; round < ROUNDS; round++) {
      const invoiceNumber = String(6000 + round);
      const [a, b] = await Promise.all(
        ['a', 'b'].map((phone) =>
          store.call(
            'POST',
            '/api/sales',
            store.invoiceBody(customer, [{ item, quantity: 1 }], {
              invoiceNumber,
              clientRequestId: `same-item-${phone}-${round}`,
            })
          )
        )
      );
      const saved = await countActiveBills(store.storeId, invoiceNumber);
      if (saved > 1) duplicateRounds++;
      rows.push(`${invoiceNumber}: ${a.status}/${b.status} saved=${saved}`);
    }
    console.log(
      `[VX-1c] same item, two keys: ${duplicateRounds}/${ROUNDS} duplicate rounds\n` +
        rows.join('\n')
    );
    expect(duplicateRounds).toBe(0);
  });

  it('two bills edited to the same new number at the same time', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 1000 });
    let duplicateRounds = 0;
    const rows: string[] = [];
    for (let round = 0; round < ROUNDS; round++) {
      const bills = [];
      for (const suffix of ['a', 'b']) {
        const created = await store.call(
          'POST',
          '/api/sales',
          store.invoiceBody(customer, [{ item, quantity: 1 }], {
            invoiceNumber: `E${round}${suffix}`,
          })
        );
        expect(created.status).toBe(201);
        bills.push(created.body.data);
      }
      const target = String(8000 + round);
      const [a, b] = await Promise.all(
        bills.map((bill) =>
          store.call('PUT', `/api/sales?id=${bill._id}`, {
            updatedAt: bill.updatedAt,
            invoiceNumber: target,
          })
        )
      );
      const saved = await countActiveBills(store.storeId, target);
      if (saved > 1) duplicateRounds++;
      rows.push(`${target}: ${a.status}/${b.status} saved=${saved}`);
    }
    console.log(
      `[VX-1d] two edits to one number: ${duplicateRounds}/${ROUNDS} rounds left two bills with one number\n` +
        rows.join('\n')
    );
    expect(duplicateRounds).toBe(0);
  });
});

describe('VX-2 one bill retried with the same key while the first copy runs', () => {
  it('saves once and moves stock once (stock bill and service-only bill)', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 1000 });
    const Sales = (await import('@/models/sales/sales.modal')).default;
    const rows: string[] = [];
    let wrongRounds = 0;
    for (let round = 0; round < ROUNDS; round++) {
      const clientRequestId = `retry-${round}`;
      const isService = round % 2 === 1;
      const body = store.invoiceBody(customer, [{ item, quantity: 1 }], {
        clientRequestId,
        invoiceNumber: String(9000 + round),
      });
      if (isService) {
        body.items = [
          { ...body.items[0], itemId: 'custom-1', isCustomService: true },
        ];
      }
      const before = await store.getStock(item._id);
      const replies = await Promise.all(
        [1, 2, 3].map(() => store.call('POST', '/api/sales', body))
      );
      const after = await store.getStock(item._id);
      const saved = await Sales.countDocuments({
        storeId: new mongoose.Types.ObjectId(store.storeId),
        clientRequestId,
      });
      const statuses = replies.map((reply) => reply.status).sort();
      const ids = new Set(replies.map((reply) => reply.body?.data?._id));
      const stockMoved = (before ?? 0) - (after ?? 0);
      const ok =
        saved === 1 &&
        stockMoved === (isService ? 0 : 1) &&
        statuses.every((status) => status === 200 || status === 201) &&
        ids.size === 1;
      if (!ok) wrongRounds++;
      rows.push(
        `${clientRequestId} ${
          isService ? 'service' : 'stock'
        }: statuses=${statuses.join(
          ','
        )} saved=${saved} stockMoved=${stockMoved} distinctIds=${
          ids.size
        } messages=${replies.map((reply) => reply.body?.message).join(' | ')}`
      );
    }
    console.log(
      `[VX-2] same-key parallel retries: ${wrongRounds}/${ROUNDS} wrong rounds\n` +
        rows.join('\n')
    );
    expect(wrongRounds).toBe(0);
  });

  it('a retry with a changed number while the first copy runs is refused, never saved twice', async () => {
    const store = createStoreClient(setup.app, setup.token);
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 1000 });
    const Sales = (await import('@/models/sales/sales.modal')).default;
    const rows: string[] = [];
    let wrongRounds = 0;
    for (let round = 0; round < 10; round++) {
      const clientRequestId = `changed-${round}`;
      const first = store.invoiceBody(customer, [{ item, quantity: 1 }], {
        clientRequestId,
        invoiceNumber: `C${round}-1`,
      });
      const second = { ...first, invoiceNumber: `C${round}-2` };
      const replies = await Promise.all([
        store.call('POST', '/api/sales', first),
        store.call('POST', '/api/sales', second),
      ]);
      const saved = await Sales.countDocuments({
        storeId: new mongoose.Types.ObjectId(store.storeId),
        clientRequestId,
      });
      if (saved !== 1) wrongRounds++;
      rows.push(
        `${clientRequestId}: ${replies
          .map((reply) => `${reply.status} ${reply.body?.message}`)
          .join(' || ')} saved=${saved}`
      );
    }
    console.log(`[VX-2b] changed retry in flight\n` + rows.join('\n'));
    expect(wrongRounds).toBe(0);
  });
});
