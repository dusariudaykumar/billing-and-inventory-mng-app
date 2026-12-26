import assert from 'node:assert/strict';
import { test } from 'node:test';
import { billNumberError, invoiceNumberStatus } from '../bill/invoice-number.ts';

const lengthError = 'Enter an invoice number of at most 20 characters.';

test('a bill number must not be empty', () => {
  assert.equal(billNumberError('   '), lengthError);
});

test('a bill number is at most 20 characters, spaces around not counted', () => {
  assert.equal(billNumberError(' ' + 'A'.repeat(20) + ' '), undefined);
  assert.equal(billNumberError('A'.repeat(21)), lengthError);
});

test('a new bill shows the server next free number', () => {
  assert.deepEqual(
    invoiceNumberStatus(null, { currentData: '0251', isFetching: false }),
    { number: '0251', loading: false }
  );
});

test('when the server has no next number, none is shown and the shop types one', () => {
  assert.deepEqual(
    invoiceNumberStatus(null, { currentData: null, isFetching: false }),
    { number: null, loading: false }
  );
});

test('a typed number wins over the server number', () => {
  assert.deepEqual(
    invoiceNumberStatus('A-7', { currentData: '0251', isFetching: false }),
    { number: 'A-7', loading: false }
  );
});

test('while the next number loads, no older number is shown', () => {
  assert.deepEqual(
    invoiceNumberStatus(null, { currentData: '0251', isFetching: true }),
    { number: null, loading: true }
  );
});

test('a failed call shows its error and never a guessed number', () => {
  const error = { message: 'Could not reach the server.' };
  assert.deepEqual(invoiceNumberStatus(null, { isFetching: false, error }), {
    number: null,
    loading: false,
    error,
  });
});

test('while a failed call is sent again, its error stays on the screen', () => {
  const error = { message: 'Could not reach the server.' };
  assert.deepEqual(invoiceNumberStatus(null, { isFetching: true, error }), {
    number: null,
    loading: true,
    error,
  });
});
