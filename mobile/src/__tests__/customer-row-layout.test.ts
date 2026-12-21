import assert from 'node:assert/strict';
import { test } from 'node:test';
import { customerRowLayout, totalsFitInColumns } from '../customers/row-layout.ts';

const detail = '2 bills · last on 19 Dec';

test('a short amount keeps the initials and one line for name and amount', () => {
  assert.deepEqual(
    customerRowLayout({ rowWidth: 288, amountWidth: 70, dueWordWidth: 28, detail, fontScale: 1 }),
    { avatar: true, amountBelow: false }
  );
});

test('a crore amount drops the initials before it cuts the name', () => {
  assert.deepEqual(
    customerRowLayout({ rowWidth: 288, amountWidth: 150, dueWordWidth: 28, detail, fontScale: 1 }),
    { avatar: false, amountBelow: false }
  );
});

test('at font 1.3 a crore amount moves under the name', () => {
  assert.deepEqual(
    customerRowLayout({ rowWidth: 288, amountWidth: 195, dueWordWidth: 36, detail, fontScale: 1.3 }),
    { avatar: false, amountBelow: true }
  );
});

test('customer totals: lakh amounts fit three tiles, crore amounts take rows', () => {
  assert.equal(totalsFitInColumns(['₹1,84,500', '₹1,20,000', '4'], 320, 1), true);
  assert.equal(totalsFitInColumns(['₹30,04,39,910.75', '₹1,13,25,000.50', '2'], 320, 1), false);
});
