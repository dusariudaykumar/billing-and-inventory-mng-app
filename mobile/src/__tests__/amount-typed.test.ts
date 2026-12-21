import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amountTyped } from '../bills/amount-typed.ts';

test('leading zeros are dropped before grouping', () => {
  assert.equal(amountTyped('0000000', 225), '0');
  assert.equal(amountTyped('005', 225), '5');
  assert.equal(amountTyped('0.50', 225), '0.50');
});

test('commas from the grouped figure are removed', () => {
  assert.equal(amountTyped('1,25,000', 12500000), '125000');
});

test('one digit more than the due is kept, so too much still shows', () => {
  assert.equal(amountTyped('22', 225), '22');
  assert.equal(amountTyped('2891114910', 289114910_25), '2891114910');
});

test('a second extra digit is refused', () => {
  assert.equal(amountTyped('225', 225), null);
  assert.equal(amountTyped('28911149102', 289114910_25), null);
});

test('a third digit after the point is kept, so its reason shows, and a fourth is refused', () => {
  assert.equal(amountTyped('2.255', 225), '2.255');
  assert.equal(amountTyped('2.2555', 225), null);
});
