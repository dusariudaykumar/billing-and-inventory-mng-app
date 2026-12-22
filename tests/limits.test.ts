import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  setUpTestApp,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;
let store: StoreClient;
let customer: any;
let item: any;

const PRICE_MESSAGE = 'The price can be at most ₹9,99,99,999.99.';
const QUANTITY_MESSAGE = 'The quantity can be at most 1,00,000.';
const TOTAL_MESSAGE = 'The bill total can be at most ₹9,99,99,99,999.99.';
const STOCK_MESSAGE = 'Stock can be at most 1,00,000.';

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

const show = (label: string, reply: { status: number; body: any }) =>
  `${label}: ${reply.status} ${reply.body?.message}`;

const serviceLine = (overrides: Record<string, unknown>) => ({
  itemId: 'custom-1',
  name: 'Repair',
  quantity: 1,
  sellingPrice: 100,
  amount: 100,
  discount: 0,
  units: 'Piece',
  isCustomService: true,
  ...overrides,
});

const billWithLines = (lines: unknown[], totalAmount: unknown = 100) => ({
  ...store.invoiceBody(customer, [{ item, quantity: 1 }]),
  items: lines,
  totalAmount,
  dueAmount: totalAmount,
});

describe('VX-5 limits on a new bill', () => {
  it('holds for plain numbers at the edge (control)', async () => {
    const stockLine = (overrides: Record<string, unknown>) => ({
      ...store.invoiceBody(customer, [{ item, quantity: 1 }]).items[0],
      ...overrides,
    });
    const replies = {
      'price 99999999.99': await store.call(
        'POST',
        '/api/sales',
        billWithLines(
          [stockLine({ sellingPrice: 99999999.99, amount: 99999999.99 })],
          99999999.99
        )
      ),
      'price 100000000': await store.call(
        'POST',
        '/api/sales',
        billWithLines([stockLine({ sellingPrice: 100000000 })])
      ),
      'quantity 100000.001': await store.call(
        'POST',
        '/api/sales',
        billWithLines([stockLine({ quantity: 100000.001 })])
      ),
      'service quantity -100001': await store.call(
        'POST',
        '/api/sales',
        billWithLines([serviceLine({ quantity: -100001 })])
      ),
      'total 9999999999.99': await store.call(
        'POST',
        '/api/sales',
        billWithLines(
          [
            serviceLine({
              sellingPrice: 99999999.99,
              quantity: 100,
              amount: 9999999999,
            }),
            serviceLine({
              name: 'Visit',
              sellingPrice: 0.99,
              quantity: 0,
              amount: 0.99,
            }),
          ],
          9999999999.99
        )
      ),
      'total 10000000000': await store.call(
        'POST',
        '/api/sales',
        billWithLines([stockLine({})], 10000000000)
      ),
      'total 1e309': await store.call(
        'POST',
        '/api/sales',
        JSON.parse(
          JSON.stringify(billWithLines([stockLine({})], 1)).replace(
            '"totalAmount":1',
            '"totalAmount":1e309'
          )
        )
      ),
    };
    console.log(
      '[VX-5a]\n' +
        Object.entries(replies)
          .map(([label, reply]) => show(label, reply))
          .join('\n')
    );
    expect(replies['price 99999999.99'].status).toBe(201);
    expect(replies['price 100000000'].body.message).toBe(PRICE_MESSAGE);
    expect(replies['quantity 100000.001'].body.message).toBe(QUANTITY_MESSAGE);
    expect(replies['service quantity -100001'].body.message).toBe(
      QUANTITY_MESSAGE
    );
    expect(replies['total 9999999999.99'].status).toBe(201);
    expect(replies['total 10000000000'].body.message).toBe(TOTAL_MESSAGE);
  });

  it('a price sent as text above the limit must be refused with the price message', async () => {
    const stockLine = store.invoiceBody(customer, [{ item, quantity: 1 }])
      .items[0];
    const reply = await store.call(
      'POST',
      '/api/sales',
      billWithLines([{ ...stockLine, sellingPrice: '999999999999' }])
    );
    const saved = reply.body?.data?._id
      ? await store.getInvoice(reply.body.data._id)
      : null;
    console.log(
      `[VX-5b] ${show(
        'stock line, sellingPrice "999999999999"',
        reply
      )}; saved line price = ${JSON.stringify(saved?.items?.[0]?.sellingPrice)}`
    );
    expect(reply.status).toBe(400);
    expect(reply.body.message).toBe(PRICE_MESSAGE);
  });

  it('a service line quantity sent as text above the limit must be refused with the quantity message', async () => {
    const reply = await store.call(
      'POST',
      '/api/sales',
      billWithLines([serviceLine({ quantity: '99999999' })])
    );
    const saved = reply.body?.data?._id
      ? await store.getInvoice(reply.body.data._id)
      : null;
    console.log(
      `[VX-5c] ${show(
        'service line, quantity "99999999"',
        reply
      )}; saved line quantity = ${JSON.stringify(saved?.items?.[0]?.quantity)}`
    );
    expect(reply.status).toBe(400);
    expect(reply.body.message).toBe(QUANTITY_MESSAGE);
  });

  it('a price far below zero must be refused', async () => {
    const stockLine = store.invoiceBody(customer, [{ item, quantity: 1 }])
      .items[0];
    const reply = await store.call(
      'POST',
      '/api/sales',
      billWithLines([{ ...stockLine, sellingPrice: -999999999999 }])
    );
    const saved = reply.body?.data?._id
      ? await store.getInvoice(reply.body.data._id)
      : null;
    console.log(
      `[VX-5d] ${show(
        'stock line, sellingPrice -999999999999',
        reply
      )}; saved line price = ${JSON.stringify(saved?.items?.[0]?.sellingPrice)}`
    );
    expect(reply.status).toBe(400);
  });
});

describe('VX-6 limits on an edited bill', () => {
  const createBill = async () => {
    const created = await store.call(
      'POST',
      '/api/sales',
      store.invoiceBody(customer, [{ item, quantity: 1 }])
    );
    expect(created.status).toBe(201);
    return created.body.data;
  };
  const edit = (bill: any, changes: Record<string, unknown>) =>
    store.call('PUT', `/api/sales?id=${bill._id}`, {
      updatedAt: bill.updatedAt,
      ...changes,
    });

  it('holds for plain numbers (control)', async () => {
    const bill = await createBill();
    const replies = {
      'price 100000000': await edit(bill, {
        items: [{ ...bill.items[0], sellingPrice: 100000000 }],
        totalAmount: 50,
      }),
      'quantity 100001': await edit(bill, {
        items: [{ ...bill.items[0], quantity: 100001 }],
        totalAmount: 50,
      }),
      'total 10000000000': await edit(bill, { totalAmount: 10000000000 }),
      'number of 21 characters': await edit(bill, {
        invoiceNumber: '123456789012345678901',
      }),
    };
    console.log(
      '[VX-6a]\n' +
        Object.entries(replies)
          .map(([label, reply]) => show(label, reply))
          .join('\n')
    );
    expect(replies['price 100000000'].body.message).toBe(PRICE_MESSAGE);
    expect(replies['quantity 100001'].body.message).toBe(QUANTITY_MESSAGE);
    expect(replies['total 10000000000'].body.message).toBe(TOTAL_MESSAGE);
    expect(replies['number of 21 characters'].body.message).toBe(
      'Enter an invoice number of at most 20 characters.'
    );
  });

  it('a price sent as text above the limit must be refused on edit', async () => {
    const bill = await createBill();
    const reply = await edit(bill, {
      items: [{ ...bill.items[0], sellingPrice: '999999999999' }],
      totalAmount: 50,
    });
    const saved = await store.getInvoice(bill._id);
    console.log(
      `[VX-6b] ${show(
        'edit, sellingPrice "999999999999"',
        reply
      )}; saved line price = ${JSON.stringify(saved?.items?.[0]?.sellingPrice)}`
    );
    expect(reply.status).toBe(400);
    expect(reply.body.message).toBe(PRICE_MESSAGE);
  });

  it('a service quantity sent as text above the limit must be refused on edit', async () => {
    const bill = await createBill();
    const reply = await edit(bill, {
      items: [bill.items[0], serviceLine({ quantity: '99999999' })],
      totalAmount: 150,
    });
    const saved = await store.getInvoice(bill._id);
    console.log(
      `[VX-6c] ${show(
        'edit, service quantity "99999999"',
        reply
      )}; saved line quantity = ${JSON.stringify(saved?.items?.[1]?.quantity)}`
    );
    expect(reply.status).toBe(400);
    expect(reply.body.message).toBe(QUANTITY_MESSAGE);
  });

  it('the same number padded with 30 spaces must not be saved longer than 20 characters', async () => {
    const bill = await createBill();
    const padded = `${bill.invoiceNumber}${' '.repeat(30)}`;
    const reply = await edit(bill, { invoiceNumber: padded });
    const saved = await store.getInvoice(bill._id);
    console.log(
      `[VX-6d] ${show(
        'edit, same number + 30 spaces',
        reply
      )}; saved number = ${JSON.stringify(saved?.invoiceNumber)} (${
        saved?.invoiceNumber.length
      } characters)`
    );
    expect(saved?.invoiceNumber.length).toBeLessThanOrEqual(20);
  });
});

describe('VX-7 limits on stock', () => {
  const stockCall = (method: string, path: string, body: unknown) =>
    store.call(method, path, body);

  it('Change stock holds at the edge (control)', async () => {
    const fresh = await store.addItem({ quantity: 99999.5 });
    const replies = {
      'add 0.5 to 99999.5': await store.changeStock(fresh._id, 0.5),
      'add 0.001 to 100000': await store.changeStock(fresh._id, 0.001),
      'add 100000.001': await store.changeStock(fresh._id, 100000.001),
      'add "5" as text': await store.changeStock(fresh._id, '5'),
      'remove 100000.001': await store.changeStock(fresh._id, -100000.001),
      'remove 100000': await store.changeStock(fresh._id, -100000),
      'remove 0.001 from 0': await store.changeStock(fresh._id, -0.001),
    };
    console.log(
      '[VX-7a]\n' +
        Object.entries(replies)
          .map(([label, reply]) => show(label, reply))
          .join('\n') +
        `\nstock now = ${await store.getStock(fresh._id)}`
    );
    expect(replies['add 0.5 to 99999.5'].status).toBe(200);
    expect(replies['add 0.001 to 100000'].body.message).toBe(STOCK_MESSAGE);
    expect(replies['add 100000.001'].body.message).toBe(QUANTITY_MESSAGE);
    expect(replies['add "5" as text'].body.message).toBe(STOCK_MESSAGE);
    expect(replies['remove 100000'].status).toBe(200);
    expect(replies['remove 0.001 from 0'].status).toBe(409);
  });

  it('a new item with quantity and prices sent as text above the limits must be refused', async () => {
    const reply = await stockCall('POST', '/api/inventory', {
      name: 'Big rod',
      purchasePrice: '999999999999',
      sellingPrice: '999999999999',
      quantity: '99999999',
      units: 'Piece',
    });
    console.log(
      `[VX-7b] ${show('new item with text numbers', reply)}; saved quantity=${
        reply.body?.data?.quantity
      } purchasePrice=${reply.body?.data?.purchasePrice} sellingPrice=${
        reply.body?.data?.sellingPrice
      }`
    );
    expect(reply.status).toBe(400);
  });

  it('an item edit with quantity and price sent as text above the limits must be refused', async () => {
    const reply = await stockCall('PUT', `/api/inventory?id=${item._id}`, {
      updatedAt: item.updatedAt,
      quantity: '99999999',
      sellingPrice: '999999999999',
    });
    console.log(
      `[VX-7c] ${show(
        'item edit with text numbers',
        reply
      )}; stock now = ${await store.getStock(item._id)}; saved sellingPrice=${
        reply.body?.data?.sellingPrice
      }`
    );
    expect(reply.status).toBe(400);
  });

  it('an item edit with a plain number above the limit is refused (control)', async () => {
    const quantity = await stockCall('PUT', `/api/inventory?id=${item._id}`, {
      updatedAt: item.updatedAt,
      quantity: 100001,
    });
    const price = await stockCall('PUT', `/api/inventory?id=${item._id}`, {
      updatedAt: item.updatedAt,
      purchasePrice: 100000000,
    });
    console.log(
      `[VX-7d] ${show('quantity 100001', quantity)}\n${show(
        'purchasePrice 100000000',
        price
      )}`
    );
    expect(quantity.body.message).toBe(STOCK_MESSAGE);
    expect(price.body.message).toBe(PRICE_MESSAGE);
  });
});
