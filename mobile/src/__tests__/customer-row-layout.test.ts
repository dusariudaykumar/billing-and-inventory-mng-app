import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  mayFitBeside,
  paymentFitsBesideNumber,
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

const tile = (labelWidth: number, valueWidth: number) => ({ labelWidth, valueWidth });

test('customer totals: three tiles when every label and value fits a third of the row', () => {
  assert.equal(totalsFitInColumns([tile(60, 76), tile(30, 76), tile(32, 10)], 320), true);
});

test('customer totals: a value or a label wider than its tile moves all totals to rows', () => {
  // "₹8,050" measured 80 dp at font 1.5, in a 101 dp tile with 24 dp padding.
  assert.equal(totalsFitInColumns([tile(60, 80), tile(42, 20), tile(46, 15)], 320), false);
  // "Business" measured 84 dp at font 1.5 beside a short value.
  assert.equal(totalsFitInColumns([tile(84, 40), tile(42, 20), tile(46, 15)], 320), false);
});

test('customer totals as rows: values sit beside their labels while each row fits, else all go under them', () => {
  assert.equal(totalsFitBesideLabels([tile(64, 150), tile(32, 130), tile(36, 10)], 320), true);
  assert.equal(totalsFitBesideLabels([tile(96, 225), tile(48, 195), tile(54, 15)], 320), false);
});

test('a row moved below can try beside again only when the name clearly fits in two lines there', () => {
  // "Lakshmi Narasimha Drilling", about 230 dp, beside a 110 dp amount in a 288 dp row.
  assert.equal(mayFitBeside({ textWidth: 230, nameWidth: 288, amountWidth: 110, fontScale: 1 }), true);
  // The 61-letter name needs more than two lines beside the amount.
  assert.equal(mayFitBeside({ textWidth: 520, nameWidth: 288, amountWidth: 150, fontScale: 1 }), false);
});

test('Take payment stays beside a number whose widest group fits the room left, and moves under it otherwise', () => {
  const groupWidths = [61, 52, 31, 96];
  assert.equal(paymentFitsBesideNumber({ groupWidths, rowWidth: 328, paymentWidth: 160 }), true);
  assert.equal(paymentFitsBesideNumber({ groupWidths: groupWidths.map((width) => width * 1.43), rowWidth: 328, paymentWidth: 200 }), false);
  assert.equal(paymentFitsBesideNumber({ groupWidths: [96], rowWidth: 268, paymentWidth: 160 }), true);
});
