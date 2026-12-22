import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BillMode, Line } from '../bill/draft.ts';
import { keepsSavedLines, keepsSavedMoney } from '../bill/saved-money.ts';

const savedLine = (key: string): Line =>
  ({
    kind: 'stock',
    key,
    itemId: key,
    name: 'Grease ' + key,
    units: 'KG',
    price: 39900,
    quantity: 0.205,
    makeUsual: false,
    saved: { amount: 81.795 },
  } as Line);

const mode: Extract<BillMode, { kind: 'edit' }> = {
  kind: 'edit',
  invoiceId: 'bill',
  updatedAt: '',
  customerPaid: 163.59,
  savedTotalAmount: 163.59,
  savedDiscount: 0,
  savedLineCount: 2,
  savedQuantities: {},
};

test('an edit of the note or customer keeps the saved money', () => {
  const lines = [savedLine('a'), savedLine('b')];
  assert.equal(keepsSavedMoney({ lines, discount: 0 }, mode), true);
});

test('lines in another order still keep the saved money', () => {
  const lines = [savedLine('b'), savedLine('a')];
  assert.equal(keepsSavedMoney({ lines, discount: 0 }, mode), true);
});

test('a changed, added or removed line takes the total from the lines', () => {
  const changed = { ...savedLine('b'), saved: undefined } as Line;
  assert.equal(keepsSavedLines([savedLine('a'), changed], mode), false);
  assert.equal(
    keepsSavedLines([savedLine('a'), savedLine('b'), changed], mode),
    false
  );
  assert.equal(keepsSavedLines([savedLine('a')], mode), false);
});

test('a changed discount takes the total from the lines', () => {
  const lines = [savedLine('a'), savedLine('b')];
  assert.equal(keepsSavedMoney({ lines, discount: 100 }, mode), false);
});

test('a new bill has no saved money', () => {
  assert.equal(
    keepsSavedMoney({ lines: [savedLine('a')], discount: 0 }, { kind: 'new' }),
    false
  );
});
