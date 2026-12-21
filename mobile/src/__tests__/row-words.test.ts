import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  dayTotalLabel,
  matchedPhone,
  partsThatFit,
} from '../bills/row-words.ts';

test('a phone search that missed the bill number shows the phone', () => {
  assert.equal(matchedPhone('0001', '0002', '98765 40001'), '98765 40001');
});

test('a search that matched the bill number shows no phone', () => {
  assert.equal(matchedPhone('0001', '0001', '98765 40001'), null);
});

test('a name search shows no phone', () => {
  assert.equal(matchedPhone('Ram', '0002', '98765 40001'), null);
});

test('+91 and spaces in the search still match the saved phone', () => {
  assert.equal(
    matchedPhone('+91 98765-40001', '0002', '9876540001'),
    '9876540001',
  );
});

test('a bill without a phone shows none', () => {
  assert.equal(matchedPhone('0001', '0002', undefined), null);
});

test('parts that fit: all, some, and always the first', () => {
  assert.equal(partsThatFit(200, [50, 60, 70]), 3);
  assert.equal(partsThatFit(120, [50, 60, 70]), 2);
  assert.equal(partsThatFit(30, [50, 60, 70]), 1);
});

test('the day total says it covers every bill during a search', () => {
  assert.equal(dayTotalLabel('Today', true), 'All bills today ');
  assert.equal(dayTotalLabel('Yesterday', true), 'All bills that day ');
  assert.equal(dayTotalLabel('Today', false), '');
});
