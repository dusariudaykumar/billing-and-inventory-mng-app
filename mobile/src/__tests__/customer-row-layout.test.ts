import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitCustomerRow, totalsFitInColumns } from '../customers/row-layout.ts';

const measured = { step: 0 as const, amountWidth: 80, fontScale: 1 };

test('a short name keeps the initials and the amount beside it', () => {
  assert.equal(fitCustomerRow({ ...measured, nameWidth: 150, textWidth: 40 }), 0);
});

test('a name that needs three lines beside the initials drops them first', () => {
  // 25 letters, about 260 dp on one line.
  assert.equal(fitCustomerRow({ ...measured, nameWidth: 140, textWidth: 260 }), 1);
});

test('a 61-letter name moves the amount to its own line', () => {
  assert.equal(fitCustomerRow({ ...measured, nameWidth: 140, textWidth: 580 }), 2);
});

test('at font 1.3 a name line under 12 letters moves on even when the name is short', () => {
  assert.equal(
    fitCustomerRow({ ...measured, nameWidth: 60, textWidth: 50, amountWidth: 200, fontScale: 1.3 }),
    2
  );
});

test('a row measured too narrow once comes back when the room is clearly there', () => {
  assert.equal(fitCustomerRow({ ...measured, step: 2, nameWidth: 286, textWidth: 45 }), 0);
});

test('a row at the edge of fitting stays where it is instead of flipping back', () => {
  // Fits two lines at step 0 with 2% to spare, short of the 10% a move back needs.
  assert.equal(fitCustomerRow({ ...measured, step: 1, nameWidth: 194, textWidth: 245 }), 1);
});

test('customer totals: lakh amounts fit three tiles, crore amounts take rows', () => {
  assert.equal(totalsFitInColumns(['₹1,84,500', '₹1,20,000', '4'], 320, 1), true);
  assert.equal(totalsFitInColumns(['₹30,04,39,910.75', '₹1,13,25,000.50', '2'], 320, 1), false);
});
