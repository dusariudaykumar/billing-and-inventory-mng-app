import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  mayFitBeside,
  placeCustomerAmount,
  totalsFitBesideLabels,
  totalsFitInColumns,
} from '../customers/row-layout.ts';

test('a name in one or two lines keeps the amount beside it', () => {
  assert.equal(placeCustomerAmount({ nameLines: 2, nameWidth: 190, fontScale: 1 }), 'beside');
});

test('a name that needs a third line moves the amount below', () => {
  // "Mahesh Constructions Pvt 110" broke into three lines beside the amount.
  assert.equal(placeCustomerAmount({ nameLines: 3, nameWidth: 190, fontScale: 1 }), 'below');
});

test('at font 1.3 a name line under 12 letters moves the amount below even when the name is short', () => {
  assert.equal(placeCustomerAmount({ nameLines: 1, nameWidth: 120, fontScale: 1.3 }), 'below');
});

test('customer totals: lakh amounts fit three tiles, crore amounts take rows', () => {
  assert.equal(totalsFitInColumns(['₹1,84,500', '₹1,20,000', '4'], 320, 1), true);
  assert.equal(totalsFitInColumns(['₹30,04,39,910.75', '₹1,13,25,000.50', '2'], 320, 1), false);
});

test('customer totals as rows: crore values sit beside their labels at font 1, and all go under them at 1.5', () => {
  const rows = [
    { name: 'Business', value: '₹30,04,39,910.75' },
    { name: 'Paid', value: '₹1,13,25,000.50' },
    { name: 'Bills', value: '2' },
  ];
  assert.equal(totalsFitBesideLabels(rows, 320, 1), true);
  assert.equal(totalsFitBesideLabels(rows, 320, 1.5), false);
});

test('a row moved below can try beside again only when the name clearly fits in two lines there', () => {
  // "Lakshmi Narasimha Drilling", about 230 dp, beside a 110 dp amount in a 288 dp row.
  assert.equal(mayFitBeside({ textWidth: 230, nameWidth: 288, amountWidth: 110, fontScale: 1 }), true);
  // The 61-letter name needs more than two lines beside the amount.
  assert.equal(mayFitBeside({ textWidth: 520, nameWidth: 288, amountWidth: 150, fontScale: 1 }), false);
});
