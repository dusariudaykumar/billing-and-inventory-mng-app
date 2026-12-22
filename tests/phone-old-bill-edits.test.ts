// VX2 adversary repro: each test states what the intent requires and fails on the PR head f7aa55e.
// Test ids follow evidence/VX2/findings.md (finding 4 is a live run, not a test). On the base 3d0a4cc, F2 and F5 pass.
// The edits are built by the phone's own code (mobile/src/bill/draft.ts), from the bill as GET /api/sales returns it.
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { draftFromInvoice, editPayload } from '../mobile/src/bill/draft';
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

// A bill as the live website (main) saved it: amount = price × quantity, unrounded; total = their sum.
const addOldBill = async (
  lines: { item: any; quantity: number }[],
  { paid = false, customerId = customer._id } = {}
) => {
  const items = lines.map(({ item, quantity }) => ({
    itemId: new mongoose.Types.ObjectId(item._id),
    name: item.name,
    units: item.units,
    quantity,
    sellingPrice: item.sellingPrice,
    amount: item.sellingPrice * quantity,
    discount: 0,
    isCustomService: false,
  }));
  const totalAmount = items.reduce((sum, line) => sum + line.amount, 0);
  const { insertedId } = await mongoose.connection.db.collection('sales').insertOne({
    invoiceNumber: `OLD-${Date.now()}`,
    customerId: new mongoose.Types.ObjectId(customerId),
    storeId: new mongoose.Types.ObjectId(store.storeId),
    invoiceDate: new Date(),
    items,
    totalAmount,
    customerPaid: paid ? totalAmount : 0,
    dueAmount: paid ? 0 : totalAmount,
    discount: 0,
    status: paid ? 'Paid' : 'Unpaid',
    paymentMethod: 'Cash',
    notes: '',
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return (await store.call('GET', `/api/sales?id=${insertedId}`)).body.data;
};

// What the phone sends when the owner opens the bill, types a note and saves.
const phoneNoteEdit = (bill: any) => {
  const { draft, mode } = draftFromInvoice(bill);
  if (mode.kind !== 'edit') throw new Error('The phone did not open the bill for editing.');
  const body = editPayload({ ...draft, notes: 'a note' }, bill.invoiceNumber, mode);
  return store.call('PUT', `/api/sales?id=${bill._id}`, JSON.parse(JSON.stringify(body)));
};

describe('VX2 findings on f7aa55e', () => {
  it('F3 refuses a new line whose amount gives a total 1 paisa above quantity × price', async () => {
    const item = await store.addItem({ sellingPrice: 1, quantity: 100 });
    const line = { itemId: item._id, name: item.name, units: item.units, quantity: 1, sellingPrice: 1, amount: 1.005, discount: 0, isCustomService: false };
    const body = { ...store.invoiceBody(customer, [{ item, quantity: 10 }]), items: Array.from({ length: 10 }, () => line), totalAmount: 10.1, dueAmount: 10.1 };

    const response = await store.call('POST', '/api/sales', body);

    console.log(`[F3] ten lines of 1 × ₹1 sent with amount 1.005 and total 10.10: ${response.status} ${response.body.message}; saved total ${response.body.data?.totalAmount}`);
    expect(response.status).toBe(400);
  });

  it('F1 keeps an old paid bill paid when the phone saves only a note', async () => {
    const grease = await store.addItem({ sellingPrice: 399, quantity: 100, units: 'KG' });
    const bill = await addOldBill([{ item: grease, quantity: 0.205 }, { item: grease, quantity: 0.205 }], { paid: true });

    const response = await phoneNoteEdit(bill);
    const after = await store.getInvoice(bill._id);

    console.log(`[F1] before: total ${bill.totalAmount} paid ${bill.customerPaid} due ${bill.dueAmount} ${bill.status}; note-only edit: ${response.status} ${response.body.message}; after: total ${after!.totalAmount} paid ${after!.customerPaid} due ${after!.dueAmount} ${after!.status}`);
    expect([after!.status, after!.dueAmount]).toEqual(['Paid', 0]);
  });

  // The live website's edit form (main, components/sales/edit-invoice) totals price × quantity, so a service line
  // (quantity 0) adds ₹0: a bill with a service line that was edited there holds a total below its line amounts.
  it('F1b keeps the total of an old paid bill with a service line when the phone saves only a note', async () => {
    const rod = await store.addItem({ sellingPrice: 1000, quantity: 100 });
    const { insertedId } = await mongoose.connection.db.collection('sales').insertOne({
      invoiceNumber: `OLDS-${Date.now()}`,
      customerId: new mongoose.Types.ObjectId(customer._id),
      storeId: new mongoose.Types.ObjectId(store.storeId),
      invoiceDate: new Date(),
      items: [
        { itemId: new mongoose.Types.ObjectId(rod._id), name: rod.name, units: rod.units, quantity: 1, sellingPrice: 1000, amount: 1000, discount: 0, isCustomService: false },
        { itemId: 'custom-1700000000000', name: 'Bit grinding', units: '', quantity: 0, sellingPrice: 150, amount: 150, discount: 0, isCustomService: true },
      ],
      totalAmount: 1000,
      customerPaid: 1000,
      dueAmount: 0,
      discount: 0,
      status: 'Paid',
      paymentMethod: 'Cash',
      notes: '',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const bill = (await store.call('GET', `/api/sales?id=${insertedId}`)).body.data;

    const response = await phoneNoteEdit(bill);
    const after = await store.getInvoice(bill._id);

    console.log(`[F1b] before: total ${bill.totalAmount} paid ${bill.customerPaid} due ${bill.dueAmount} ${bill.status}; note-only edit: ${response.status} ${response.body.message}; after: total ${after!.totalAmount} paid ${after!.customerPaid} due ${after!.dueAmount} ${after!.status}`);
    expect([after!.totalAmount, after!.status, after!.dueAmount]).toEqual([1000, 'Paid', 0]);
  });

  it('F2 saves a note on an old unpaid bill whose customer is deleted', async () => {
    const powder = await store.addItem({ sellingPrice: 1, quantity: 100, units: 'KG' });
    const gone = await store.addCustomer();
    const bill = await addOldBill([{ item: powder, quantity: 0.335 }, { item: powder, quantity: 0.335 }], { customerId: gone._id });
    await mongoose.connection.db.collection('customers').updateOne({ _id: new mongoose.Types.ObjectId(gone._id) }, { $set: { isActive: false } });

    const response = await phoneNoteEdit(bill);

    console.log(`[F2] stored total ${bill.totalAmount}; note-only edit: ${response.status} ${response.body.message}`);
    expect(response.status).toBe(200);
  });

  it('F5 shows the lock fields billLock and billNumberLock in no reply', async () => {
    const item = await store.addItem({ quantity: 10 });
    const created = await store.call('POST', '/api/sales', store.invoiceBody(customer, [{ item, quantity: 1 }]));
    const bill = created.body.data;
    const replies = {
      'POST /api/customers': await store.call('POST', '/api/customers', { name: 'Lock', companyName: 'Lock', customerID: 'L', contactDetails: { phone: '9000000000' } }),
      'GET /api/customers': await store.call('GET', '/api/customers'),
      'GET /api/customers?dues=true': await store.call('GET', '/api/customers?dues=true'),
      'GET /api/customers?id': await store.call('GET', `/api/customers?id=${customer._id}`),
      'GET /api/customers?id&unpaidInvoices': await store.call('GET', `/api/customers?id=${customer._id}&unpaidInvoices=true`),
      'PUT /api/customers': await store.call('PUT', `/api/customers?id=${customer._id}`, { name: 'Renamed' }),
      'POST /api/sales': created,
      'GET /api/sales': await store.call('GET', '/api/sales'),
      'GET /api/sales?id': await store.call('GET', `/api/sales?id=${bill._id}`),
      'PUT /api/sales': await store.call('PUT', `/api/sales?id=${bill._id}`, { updatedAt: bill.updatedAt, notes: 'Lock' }),
      'GET /api/dashboard': await store.call('GET', '/api/dashboard'),
      'GET /api/stores': await store.call('GET', '/api/stores'),
    };
    const failed = Object.entries(replies).filter(([, reply]) => reply.status >= 400).map(([route, reply]) => `${route} ${reply.status}`);
    const shown = Object.entries(replies)
      .filter(([, reply]) => /billLock|billNumberLock/.test(JSON.stringify(reply.body)))
      .map(([route]) => route);

    expect(failed).toEqual([]);
    expect(shown).toEqual([]);
  });
});
