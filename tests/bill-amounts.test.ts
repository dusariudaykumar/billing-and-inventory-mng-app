import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createStoreClient,
  setUpTestApp,
  StoreClient,
} from './helpers/test-app';

let setup: Awaited<ReturnType<typeof setUpTestApp>>;
let store: StoreClient;
let customer: any;

beforeAll(async () => {
  setup = await setUpTestApp();
});

afterAll(async () => {
  await setup.tearDown();
});

beforeEach(async () => {
  store = createStoreClient(setup.app, setup.token);
  customer = await store.addCustomer();
});

const TOTAL_MISMATCH =
  'The bill total does not match its lines. Reload the bill and try again.';

const stockLine = (item: any, quantity: number, amount: number) => ({
  itemId: item._id,
  name: item.name,
  units: item.units,
  quantity,
  sellingPrice: item.sellingPrice,
  amount,
  discount: 0,
  isCustomService: false,
});

const customLine = (
  name: string,
  sellingPrice: number,
  quantity: number,
  amount: number
) => ({
  itemId: `custom-${name}`,
  name,
  units: '',
  quantity,
  sellingPrice,
  amount,
  discount: 0,
  isCustomService: true,
});

const billBody = (
  items: unknown[],
  totalAmount: number,
  discount = 0,
  invoiceNumber = '0001'
) => ({
  invoiceNumber,
  invoiceDate: new Date().toISOString(),
  customerId: customer._id,
  items,
  totalAmount,
  discount,
  customerPaid: 0,
  clientRequestId: new mongoose.Types.ObjectId().toString(),
});

const countBills = () =>
  mongoose.connection.db
    .collection('sales')
    .countDocuments({ storeId: new mongoose.Types.ObjectId(store.storeId) });

describe('VF-001 a new bill whose amounts do not match its lines', () => {
  it('refuses a total of ₹1 for one line of ₹100, and saves nothing', async () => {
    const item = await store.addItem({ sellingPrice: 100, quantity: 10 });

    const response = await store.call(
      'POST',
      '/api/sales',
      billBody([stockLine(item, 1, 100)], 1)
    );

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(TOTAL_MISMATCH);
    expect(await countBills()).toBe(0);
    expect(await store.getStock(item._id)).toBe(10);
  });

  it('refuses a total that is 1 paisa off', async () => {
    const item = await store.addItem({ sellingPrice: 100 });

    const response = await store.call(
      'POST',
      '/api/sales',
      billBody([stockLine(item, 1, 100)], 100.01)
    );

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(TOTAL_MISMATCH);
  });

  it('refuses a line amount that is not its quantity times its price', async () => {
    const item = await store.addItem({ sellingPrice: 50 });

    const response = await store.call(
      'POST',
      '/api/sales',
      billBody([stockLine(item, 2, 90)], 90)
    );

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      `The amount of ${item.name} does not match its quantity and price. Reload the bill and try again.`
    );
  });

  it('refuses a discount above the subtotal', async () => {
    const item = await store.addItem({ sellingPrice: 100 });

    const response = await store.call(
      'POST',
      '/api/sales',
      billBody([stockLine(item, 1, 100)], 0, 100.01)
    );

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      'The discount cannot be more than the subtotal of the bill.'
    );
  });

  it("saves VF-1's case 1 bill: pcs, KG with 3 decimals, metres, custom ×3, service, discount, crore amounts", async () => {
    const hammer = await store.addItem({
      sellingPrice: 99999999,
      quantity: 5,
    });
    const grease = await store.addItem({
      sellingPrice: 280,
      quantity: 10,
      units: 'KG',
    });
    const hose = await store.addItem({
      sellingPrice: 9200.5,
      quantity: 1125.067,
      units: 'Metre',
    });
    const bit = await store.addItem({ sellingPrice: 50, quantity: 6.75 });
    const items = [
      stockLine(hammer, 1, 99999999),
      stockLine(grease, 1.333, 373.24),
      stockLine(hose, 10.333, 95068.77),
      stockLine(bit, 3, 150),
      customLine('Welding', 250, 3, 750),
      customLine('Service visit', 150, 0, 150),
    ];

    const response = await store.call(
      'POST',
      '/api/sales',
      billBody(items, 100096478.67, 12.34)
    );

    expect(response.status).toBe(201);
    expect(response.body.data.totalAmount).toBe(100096478.67);
    expect(response.body.data.dueAmount).toBe(100096478.67);
    expect(await store.getStock(grease._id)).toBe(8.667);
    expect(await store.getStock(hose._id)).toBe(1114.734);
  });

  it('saves a bill the website makes from its own line rule', async () => {
    const { getBillTotals, getLineAmount } = await import(
      '@/helpers/invoice-amounts'
    );
    const item = await store.addItem({
      sellingPrice: 399,
      quantity: 5,
      units: 'KG',
    });
    const line = { ...stockLine(item, 0.205, 0), amount: 0 };
    line.amount = getLineAmount(line);
    const { afterDiscountTotalAmount } = getBillTotals([line.amount], 1.8);

    const response = await store.call(
      'POST',
      '/api/sales',
      billBody([line], afterDiscountTotalAmount, 1.8)
    );

    expect(line.amount).toBe(81.8);
    expect(response.status).toBe(201);
    expect(response.body.data.totalAmount).toBe(80);
  });
});

describe('VF-001 editing a bill saved before the amount check', () => {
  // What old web bills hold: a KG line with a 4-decimal quantity and an amount finer than a paisa.
  const addOldBill = async () => {
    const grease = await store.addItem({
      sellingPrice: 399,
      quantity: 10,
      units: 'KG',
    });
    const bit = await store.addItem({ sellingPrice: 50, quantity: 10 });
    const oldLine = {
      ...stockLine(grease, 0.2055, 81.9945),
      itemId: new mongoose.Types.ObjectId(grease._id),
    };
    const otherLine = {
      ...stockLine(bit, 1, 50),
      itemId: new mongoose.Types.ObjectId(bit._id),
    };
    const { insertedId } = await mongoose.connection.db
      .collection('sales')
      .insertOne({
        invoiceNumber: '0042',
        customerId: new mongoose.Types.ObjectId(customer._id),
        storeId: new mongoose.Types.ObjectId(store.storeId),
        invoiceDate: new Date(),
        items: [oldLine, otherLine],
        totalAmount: 131.9945,
        customerPaid: 0,
        dueAmount: 131.9945,
        discount: 0,
        status: 'Unpaid',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    const loaded = await store.call('GET', `/api/sales?id=${insertedId}`);
    return { bill: loaded.body.data, grease, bit };
  };

  const editBill = (bill: any, changes: Record<string, unknown>) =>
    store.call('PUT', `/api/sales?id=${bill._id}`, {
      updatedAt: bill.updatedAt,
      ...changes,
    });

  it('saves a change of customer with the total of the saved lines and keeps the saved total', async () => {
    const { bill } = await addOldBill();
    const otherCustomer = await store.addCustomer();

    const response = await editBill(bill, {
      customerId: otherCustomer._id,
      discount: 0,
      totalAmount: 131.99,
    });

    expect(response.status).toBe(200);
    expect(response.body.data.customerId).toBe(otherCustomer._id);
    expect(response.body.data.totalAmount).toBe(131.9945);
  });

  it('saves a change of another line, with the old line sent back as it was saved', async () => {
    const { bill } = await addOldBill();
    const [oldLine, otherLine] = bill.items;

    const response = await editBill(bill, {
      items: [oldLine, { ...otherLine, quantity: 2, amount: 100 }],
      discount: 0,
      totalAmount: 181.99,
    });

    expect(response.status).toBe(200);
    expect(response.body.data.totalAmount).toBe(181.99);
  });

  it('saves a note on the old bill and keeps its saved total', async () => {
    const { bill } = await addOldBill();

    const response = await editBill(bill, { notes: 'Delivered' });

    expect(response.status).toBe(200);
    expect(response.body.data.totalAmount).toBe(131.9945);
  });

  it('refuses a changed quantity on the old line that keeps the old amount', async () => {
    const { bill, grease } = await addOldBill();
    const [oldLine, otherLine] = bill.items;

    const response = await editBill(bill, {
      items: [{ ...oldLine, quantity: 0.5 }, otherLine],
      discount: 0,
      totalAmount: 131.99,
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      `The amount of ${grease.name} does not match its quantity and price. Reload the bill and try again.`
    );
  });

  it('refuses an edit total that does not match the lines', async () => {
    const { bill } = await addOldBill();

    const response = await editBill(bill, { discount: 0, totalAmount: 1 });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(TOTAL_MISMATCH);
  });

  it('refuses a new discount sent without a new total', async () => {
    const { bill } = await addOldBill();

    const response = await editBill(bill, { discount: 10 });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      'Send the new totalAmount with the new discount.'
    );
  });
});
