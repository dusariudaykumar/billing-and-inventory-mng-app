import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextCustomerRowStep, totalsFitInColumns } from '../customers/row-layout.ts';

const roomy = { nameLines: 1, nameWidth: 200, detailLines: 1, fontScale: 1 };

test('a short name and amount keep the initials beside them', () => {
  assert.equal(nextCustomerRowStep(0, roomy), 0);
});

test('a name over two lines drops the initials, then moves the amount down', () => {
  const long = { ...roomy, nameLines: 3 };
  assert.equal(nextCustomerRowStep(0, long), 1);
  assert.equal(nextCustomerRowStep(1, long), 2);
  assert.equal(nextCustomerRowStep(2, long), 2);
});

test('a name squeezed under 12 letters a line or a wrapped detail also moves on', () => {
  assert.equal(nextCustomerRowStep(0, { ...roomy, nameWidth: 90 }), 1);
  assert.equal(nextCustomerRowStep(0, { ...roomy, nameWidth: 120, fontScale: 1.3 }), 1);
  assert.equal(nextCustomerRowStep(1, { ...roomy, detailLines: 2 }), 2);
});

test('customer totals: lakh amounts fit three tiles, crore amounts take rows', () => {
  assert.equal(totalsFitInColumns(['₹1,84,500', '₹1,20,000', '4'], 320, 1), true);
  assert.equal(totalsFitInColumns(['₹30,04,39,910.75', '₹1,13,25,000.50', '2'], 320, 1), false);
});
