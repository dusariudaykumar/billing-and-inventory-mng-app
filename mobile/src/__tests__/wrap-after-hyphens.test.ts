import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wrapAfterHyphens } from '../format.ts';

const zeroWidthSpace = '\u200B';

test('allows a line break only after each "-"', () => {
  assert.equal(
    wrapAfterHyphens('WF3-1366-82616'),
    `WF3-${zeroWidthSpace}1366-${zeroWidthSpace}82616`
  );
});

test('leaves a number without "-" as typed', () => {
  assert.equal(wrapAfterHyphens('0251'), '0251');
});

test('keeps every character the worker typed, in order', () => {
  const typed = 'SRD/24-25-0007';
  assert.equal(wrapAfterHyphens(typed).replaceAll(zeroWidthSpace, ''), typed);
});
