import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CreatePayload, NewBill } from '../bill/draft.ts';
import {
  keepBill,
  keptBillKey,
  keysToForget,
  restoreBill,
} from '../bill/kept-bills.ts';

function memoryStore() {
  const items = new Map<string, string>();
  return {
    items,
    getItemSync: (key: string) => items.get(key) ?? null,
    setItemSync: (key: string, value: string) => void items.set(key, value),
    removeItemSync: (key: string) => items.delete(key),
    getAllKeysSync: () => [...items.keys()],
  };
}

const yesterday = '2026-12-21T05:00:00.000Z';
const todayNoon = new Date('2026-12-22T06:30:00.000Z');
const key = keptBillKey('user-1', 'store-1');

function bill(change: Partial<NewBill> = {}, invoiceDate = yesterday): NewBill {
  return {
    id: 'bill-1',
    attempt: null,
    automaticDate: yesterday,
    draft: {
      lines: [
        { kind: 'service', key: 'line-1', name: 'Bit grinding', units: 'pcs', price: 15000, quantity: 0 },
      ],
      customer: { id: 'customer-1', name: 'Ravi', companyName: '', phone: '' },
      discount: 0,
      vehicleNumber: '',
      invoiceDate,
      notes: '',
      invoiceNumber: null,
    },
    ...change,
  };
}

test('a bill with lines or a customer is kept and comes back whole', () => {
  const store = memoryStore();
  keepBill(store, key, bill({}, '2026-12-22T04:00:00.000Z'));
  const restored = restoreBill(store, key, todayNoon);
  assert.deepEqual(restored, bill({}, '2026-12-22T04:00:00.000Z'));
});

test('an empty bill, a saved bill and Start over leave nothing kept', () => {
  const store = memoryStore();
  keepBill(store, key, bill());
  keepBill(store, key, null);
  assert.equal(restoreBill(store, key, todayNoon), null);

  keepBill(store, key, bill());
  keepBill(store, key, bill({ draft: { ...bill().draft, lines: [], customer: null } }));
  assert.equal(restoreBill(store, key, todayNoon), null);
});

test('a bill kept from an earlier day opens with today', () => {
  const store = memoryStore();
  keepBill(store, key, bill());
  const restored = restoreBill(store, key, todayNoon)!;
  assert.equal(restored.draft.invoiceDate, todayNoon.toISOString());
  assert.equal(restored.automaticDate, todayNoon.toISOString());
});

test('a date the worker set stays, even on a later day', () => {
  const store = memoryStore();
  const chosen = '2026-12-20T09:15:00.000Z';
  keepBill(store, key, bill({}, chosen));
  assert.equal(restoreBill(store, key, todayNoon)!.draft.invoiceDate, chosen);
});

test('a send that is not confirmed keeps its request key and its date, so Try again sends the same bill', () => {
  const store = memoryStore();
  const attempt = {
    payload: { clientRequestId: 'request-1', invoiceDate: yesterday } as CreatePayload,
    changes: [],
  };
  keepBill(store, key, bill({ attempt, draft: { ...bill().draft, lines: [], customer: null } }));
  const restored = restoreBill(store, key, todayNoon)!;
  assert.equal(restored.attempt?.payload.clientRequestId, 'request-1');
  assert.equal(restored.draft.invoiceDate, yesterday);
});

test('each user and store has its own kept bill', () => {
  assert.notEqual(keptBillKey('user-1', 'store-1'), keptBillKey('user-1', 'store-2'));
  assert.notEqual(keptBillKey('user-1', 'store-1'), keptBillKey('user-2', 'store-1'));
});

test('a store switch or a new sign-in of the same user keeps their bills and drops the lists', () => {
  const keys = ['dashboard', 'stock', keptBillKey('user-1', 'store-1'), keptBillKey('user-1', 'store-2')];
  assert.deepEqual(keysToForget(keys, 'user-1'), ['dashboard', 'stock']);
});

test('Sign out and another user signing in drop every kept bill', () => {
  const keys = ['dashboard', keptBillKey('user-1', 'store-1')];
  assert.deepEqual(keysToForget(keys, null), keys);
  assert.deepEqual(keysToForget(keys, 'user-2'), keys);
});
