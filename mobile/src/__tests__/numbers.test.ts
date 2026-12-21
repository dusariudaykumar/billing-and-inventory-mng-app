import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupIndian, readPaise, readQuantity } from '../numbers.ts';

const pieces = { pieces: true, aboveZero: true };
const kg = { pieces: false, aboveZero: true };
const amount = { aboveZero: true };

test('empty asks for the number', () => {
  assert.deepEqual(readPaise('  ', amount), { error: 'Enter an amount.' });
  assert.deepEqual(readQuantity('', pieces), { error: 'Enter a quantity.' });
});

test('text that is not a number', () => {
  assert.deepEqual(readPaise('abc', amount), { error: 'Enter numbers only.' });
  assert.deepEqual(readQuantity('1.2.3', kg), {
    error: 'Enter numbers only.',
  });
});

test('a negative number names the minus, not the decimals', () => {
  assert.deepEqual(readPaise('-50', amount), {
    error: 'The amount cannot be less than zero.',
  });
  assert.deepEqual(readQuantity('-5', pieces), {
    error: 'The quantity cannot be less than zero.',
  });
});

test('zero where zero is not allowed', () => {
  assert.deepEqual(readPaise('0', amount), {
    error: 'Enter an amount above zero.',
  });
  assert.deepEqual(readQuantity('0.000', kg), {
    error: 'Enter a quantity above zero.',
  });
});

test('zero where zero is allowed', () => {
  assert.deepEqual(readPaise('0', { aboveZero: false }), { value: 0 });
  assert.deepEqual(readQuantity('0', { pieces: true, aboveZero: false }), {
    value: 0,
  });
});

test('too many decimals', () => {
  assert.deepEqual(readPaise('12.34567', amount), {
    error: 'Use at most 2 digits after the point.',
  });
  assert.deepEqual(readQuantity('1.2345', kg), {
    error: 'Use at most 3 digits after the point.',
  });
});

test('pieces must be whole', () => {
  assert.deepEqual(readQuantity('1.5', pieces), {
    error: 'Pieces must be a whole number.',
  });
});

test('commas and spaces are ignored', () => {
  assert.deepEqual(readPaise('1,250', amount), { value: 125000 });
  assert.deepEqual(readQuantity('1,250', pieces), { value: 1250 });
  assert.deepEqual(readPaise(' 12.5 ', amount), { value: 1250 });
});

test('KG takes three decimals', () => {
  assert.deepEqual(readQuantity('0.125', kg), { value: 0.125 });
});

test('paise stay exact for large amounts', () => {
  assert.deepEqual(readPaise('28,91,14,910.25', amount), {
    value: 28911491025,
  });
  assert.deepEqual(readPaise('0.29', amount), { value: 29 });
});

test('a number past what can be saved exactly', () => {
  assert.deepEqual(readPaise('999999999999999', amount), {
    error: 'That amount is too large to save.',
  });
});

test('Indian grouping while typing', () => {
  assert.equal(groupIndian('289114910.25'), '28,91,14,910.25');
  assert.equal(groupIndian('28,91,14,910.'), '28,91,14,910.');
  assert.equal(groupIndian('1250'), '1,250');
  assert.equal(groupIndian('999'), '999');
  assert.equal(groupIndian('abc'), 'abc');
});
