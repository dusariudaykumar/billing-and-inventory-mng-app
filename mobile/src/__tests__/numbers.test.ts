import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  billTotalError,
  groupIndian,
  readPaise,
  readPrice,
  readQuantity,
  rupeesTyped,
  stockAfterAddingError,
} from '../numbers.ts';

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

test('a price up to the maximum is read, past it is refused', () => {
  assert.deepEqual(readPrice('9,99,99,999.99', amount), {
    value: 9_99_99_999_99,
  });
  assert.deepEqual(readPrice('10,00,00,000', amount), {
    error: 'The price can be at most ₹9,99,99,999.99.',
  });
  assert.deepEqual(readPrice('999999999999999', amount), {
    error: 'The price can be at most ₹9,99,99,999.99.',
  });
});

test('a quantity up to 1,00,000 is read, past it is refused', () => {
  assert.deepEqual(readQuantity('1,00,000', pieces), { value: 100000 });
  assert.deepEqual(readQuantity('100000.000', kg), { value: 100000 });
  assert.deepEqual(readQuantity('100001', pieces), {
    error: 'The quantity can be at most 1,00,000.',
  });
  assert.deepEqual(readQuantity('100000.001', kg), {
    error: 'The quantity can be at most 1,00,000.',
  });
});

test('a bill total past the maximum is refused', () => {
  assert.equal(billTotalError(999_99_99_999_99), undefined);
  assert.equal(
    billTotalError(999_99_99_999_99 + 1),
    'The bill total can be at most ₹9,99,99,99,999.99.'
  );
});

test('Change stock refuses a stock above 1,00,000 after the change', () => {
  assert.equal(stockAfterAddingError(1_00_000), undefined);
  assert.equal(
    stockAfterAddingError(1_00_000.001),
    'Stock can be at most 1,00,000.'
  );
});

test('a rupee field groups what is typed and refuses a third decimal', () => {
  assert.equal(rupeesTyped('125000', '12500'), '1,25,000');
  assert.equal(rupeesTyped('1,250.5', '1,250.'), '1,250.5');
  assert.equal(rupeesTyped('1,250.55', '1,250.5'), '1,250.55');
  assert.equal(rupeesTyped('1,250.555', '1,250.55'), '1,250.55');
  assert.equal(rupeesTyped('1,250.505', '1,250.05'), '1,250.05');
});

test('a rupee field refuses a second decimal point', () => {
  assert.equal(rupeesTyped('280.51.', '280.51'), '280.51');
  assert.equal(rupeesTyped('280.5.', '280.5'), '280.5');
  assert.equal(rupeesTyped('280..', '280.'), '280.');
  assert.equal(rupeesTyped('2.80.5', '280.5'), '280.5');
});
