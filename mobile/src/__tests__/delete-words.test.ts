import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  billDeletedToast,
  deleteBillBody,
  deleteBillHint,
} from '../bills/delete-words.ts';

const stockLine = { isCustomService: false };
const serviceLine = { isCustomService: true };

function bill(lines: { isCustomService: boolean }[], dueAmount: number) {
  return { items: lines, dueAmount } as Parameters<typeof deleteBillBody>[0];
}

test('stock lines and an unpaid amount', () => {
  assert.equal(
    deleteBillBody(bill([stockLine, serviceLine], 289114910.25)),
    "Its items go back to stock, and the customer's due goes down by ₹28,91,14,910.25. You cannot undo this."
  );
});

test('stock lines, nothing due', () => {
  assert.equal(
    deleteBillBody(bill([stockLine], 0)),
    'Its items go back to stock. You cannot undo this.'
  );
});

test('no stock lines, an unpaid amount', () => {
  assert.equal(
    deleteBillBody(bill([serviceLine], 500)),
    "The customer's due goes down by ₹500. You cannot undo this."
  );
});

test('neither', () => {
  assert.equal(deleteBillBody(bill([serviceLine], 0)), 'You cannot undo this.');
});

test('a service-only bill: the row and the toast do not mention stock', () => {
  const services = { items: [serviceLine] } as Parameters<
    typeof billDeletedToast
  >[0];
  assert.equal(deleteBillHint(services), undefined);
  assert.equal(billDeletedToast(services), 'Bill deleted.');
});

test('a bill with stock lines: the row and the toast mention stock', () => {
  const stock = { items: [stockLine, serviceLine] } as Parameters<
    typeof billDeletedToast
  >[0];
  assert.equal(deleteBillHint(stock), 'Stock for its items goes back');
  assert.equal(billDeletedToast(stock), 'Bill deleted. Stock updated.');
});
