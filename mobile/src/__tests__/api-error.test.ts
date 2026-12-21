import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conflict, describeError } from '../data/api-error.ts';

test('a stale save shows the app sentence, not the server text', () => {
  const error = describeError({
    status: 409,
    data: { success: false, message: 'Changed on another device. Reload.' },
  });
  assert.equal(error.message, conflict);
});

test('a 409 with no message is a stale save', () => {
  assert.equal(describeError({ status: 409, data: null }).message, conflict);
});

test('a 409 that names what changed keeps the server sentence', () => {
  const message = 'Grinding cup was removed from stock. Reload.';
  const error = describeError({ status: 409, data: { success: false, message } });
  assert.equal(error.message, message);
});

test('a refusal keeps its code', () => {
  const error = describeError({
    status: 400,
    data: { success: false, message: 'Name taken.', code: 'ITEM_NAME_TAKEN' },
  });
  assert.deepEqual(error, { status: 400, message: 'Name taken.', code: 'ITEM_NAME_TAKEN' });
});

test('no connection says so', () => {
  const error = describeError({ status: 'FETCH_ERROR', error: 'Network request failed' });
  assert.equal(error.message, 'Could not reach the server. Check your connection and try again.');
});
