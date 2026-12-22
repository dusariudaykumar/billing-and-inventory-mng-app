import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainText } from '../lib/plain-text.ts';

test('joins strings and numbers', () => {
  assert.equal(plainText(['Owes ', '₹23,200', ' on ', 1, ' other bill']), 'Owes ₹23,200 on 1 other bill');
});

test('skips children that render nothing', () => {
  assert.equal(plainText(['Sri Ranga Rock Drills', false, null, undefined]), 'Sri Ranga Rock Drills');
});

test('reads nested arrays', () => {
  assert.equal(plainText([['Bill ', '#0251'], ' · Ravi']), 'Bill #0251 · Ravi');
});

test('gives up when a child is an element', () => {
  assert.equal(plainText(['Total ', { type: 'Text', props: {} }]), undefined);
});
