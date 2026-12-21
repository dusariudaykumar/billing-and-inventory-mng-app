import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  conflict,
  describeError,
  isChangedElsewhere,
  isResultUnknown,
} from '../data/api-error.ts';

test('a stale save is known by its code and shows the app sentence', () => {
  const error = describeError({
    status: 409,
    data: {
      success: false,
      message: 'Changed on another device. Reload.',
      code: 'CHANGED_ON_ANOTHER_DEVICE',
    },
  });
  assert.equal(error.message, conflict);
  assert.equal(isChangedElsewhere(error), true);
});

test('a stale-save sentence without the code is not taken as a stale save', () => {
  const message = 'Changed on another device. Reload.';
  const error = describeError({ status: 409, data: { success: false, message } });
  assert.equal(error.message, message);
  assert.equal(isChangedElsewhere(error), false);
});

test('no reply and the server deadline leave the result unknown; 503 does not', () => {
  const unknown = [
    { status: 'FETCH_ERROR', error: 'Network request failed' },
    { status: 'TIMEOUT_ERROR', error: 'AbortError' },
    {
      status: 504,
      data: {
        success: false,
        message:
          'The server did not finish in time. The change may already be saved. Try again to check it safely.',
      },
    },
    { status: 'PARSING_ERROR', originalStatus: 504, data: '<html>', error: 'SyntaxError' },
  ] as const;
  for (const reply of unknown) assert.equal(isResultUnknown(describeError(reply)), true);
  const unavailable = describeError({ status: 503, data: null });
  assert.equal(isResultUnknown(unavailable), false);
  assert.equal(isResultUnknown(describeError({ status: 500, data: null })), false);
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
