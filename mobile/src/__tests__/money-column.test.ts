import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moneyColumn } from '../bills/money-column.ts';

test('whole amounts stay whole when no amount has paise', () => {
  assert.deepEqual(moneyColumn([100, 2500]), ['₹100', '₹2,500']);
});

test('every amount shows paise when one has paise', () => {
  assert.deepEqual(moneyColumn([289114910.25, 289114908]), [
    '₹28,91,14,910.25',
    '₹28,91,14,908.00',
  ]);
});
