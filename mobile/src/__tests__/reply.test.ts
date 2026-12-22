import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readReply } from '../data/reply.ts';

const deleteBill = { method: 'DELETE', endpoint: 'deleteInvoice' };
const getBill = { method: 'GET', endpoint: 'invoice' };

test('a DELETE reply without data is a success with null data, never undefined', () => {
  const read = readReply({ success: true, message: 'Invoice deleted successfully.' }, deleteBill);
  assert.deepEqual(read, { data: null });
});

test('a reply with data returns the data', () => {
  assert.deepEqual(readReply({ success: true, data: { id: 'a' } }, getBill), { data: { id: 'a' } });
});

test('an empty or unreadable reply is an error, also for a DELETE', () => {
  for (const reply of [null, undefined, 'Bad gateway', {}]) {
    const read = readReply(reply, deleteBill);
    assert.equal(read.error?.message, 'The server sent an incomplete reply. Try again.');
  }
});

test('a refusal shows the server sentence', () => {
  const read = readReply({ success: false, message: 'Bill not found.' }, deleteBill);
  assert.equal(read.error?.message, 'Bill not found.');
});

test('a read without data is an error', () => {
  assert.equal(readReply({ success: true }, getBill).error?.status, 'CUSTOM_ERROR');
});

test('sign-up returns the server sentence', () => {
  assert.deepEqual(readReply({ success: true, message: 'Account created.' }, { method: 'PUT', endpoint: 'signup' }), { data: 'Account created.' });
});
