import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSaveUnconfirmed } from '../data/api-error.ts';

test('a lost reply or a 504 leaves the save unconfirmed', () => {
  assert.equal(isSaveUnconfirmed(false, { status: 504 }), true);
  assert.equal(isSaveUnconfirmed(false, { status: 'FETCH_ERROR' }), true);
  assert.equal(isSaveUnconfirmed(false, { status: 'TIMEOUT_ERROR' }), true);
});

test('a 503 on the first send says nothing was saved', () => {
  assert.equal(isSaveUnconfirmed(false, { status: 503 }), false);
});

test('after an unconfirmed save, a 503 or 500 on Try again keeps it unconfirmed', () => {
  assert.equal(isSaveUnconfirmed(true, { status: 503 }), true);
  assert.equal(isSaveUnconfirmed(true, { status: 500 }), true);
});

test('after an unconfirmed save, a refusal of the bill settles it', () => {
  assert.equal(isSaveUnconfirmed(true, { status: 400 }), false);
  assert.equal(isSaveUnconfirmed(true, { status: 404 }), false);
  assert.equal(isSaveUnconfirmed(true, { status: 409 }), false);
});

test('after an unconfirmed save, a refusal before the bill was looked at keeps it unconfirmed', () => {
  assert.equal(isSaveUnconfirmed(true, { status: 401 }), true);
  assert.equal(isSaveUnconfirmed(true, { status: 429 }), true);
});
