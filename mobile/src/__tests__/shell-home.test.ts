import assert from 'node:assert/strict';
import { test } from 'node:test';
import { figuresTime, quantity, splitPaise, wholeRupees } from '../format.ts';
import { claimErrorSignal, isNewFailure } from '../ui/error-signal.ts';
import { scrollToReveal } from '../ui/keyboard-math.ts';
import { minTitleWidth, rowLayout } from '../ui/row-layout.ts';

test('hero amounts split the paise off for the smaller part', () => {
  assert.deepEqual(splitPaise('₹39,42,51,167.16'), {
    rupees: '₹39,42,51,167',
    paise: '.16',
  });
  assert.deepEqual(splitPaise('₹1,84,500'), { rupees: '₹1,84,500', paise: '' });
});

test('the month comparison is in whole rupees', () => {
  assert.equal(wholeRupees(500680166.41), '₹50,06,80,166');
  assert.equal(wholeRupees(0.5), '₹1');
  assert.equal(wholeRupees(1200), '₹1,200');
  assert.equal(wholeRupees(293767744.66), '₹29,37,67,745');
  assert.equal(wholeRupees(293767744.5), '₹29,37,67,745');
  assert.equal(wholeRupees(293767744.49), '₹29,37,67,744');
});

test('offline figures name the time they were loaded', () => {
  const loaded = Date.parse('2026-12-21T11:03:00Z');
  assert.match(figuresTime(loaded, '2026-12-21'), /^4:33\s?pm$/i);
  assert.match(figuresTime(loaded, '2026-12-22'), /^21 Dec,? 4:33\s?pm$/i);
});

test('a row keeps the name at about 12 letters before it changes shape', () => {
  const minTitle = minTitleWidth(1);
  const common = { leadingWidth: 42, minTitle };
  assert.equal(rowLayout({ ...common, width: 0, asideWidth: 90 }), 'inline');
  assert.equal(rowLayout({ ...common, width: 328, asideWidth: 90 }), 'inline');
  assert.equal(rowLayout({ ...common, width: 328, asideWidth: 180 }), 'noLeading');
  assert.equal(rowLayout({ ...common, width: 328, asideWidth: 230 }), 'stacked');
  assert.ok(minTitleWidth(1.3) > minTitle);
});

test('one failure vibrates once, also when the worker opens several screens that show it', () => {
  const offline = 'Could not reach the server. Check your connection and try again.';
  assert.equal(claimErrorSignal(offline, 10_000), true);
  assert.equal(claimErrorSignal(offline, 10_400), false);
  assert.equal(claimErrorSignal(offline, 25_000), false);
  assert.equal(claimErrorSignal('The server is unavailable. Please try again.', 25_000), true);
  assert.equal(claimErrorSignal(offline, 41_000), true);
});

test('a refetch with the same error stays silent; a new message or a failed Retry does not', () => {
  const message = 'The server is unavailable.';
  assert.equal(isNewFailure({ signalledMessage: null, message, retried: false }), true);
  assert.equal(isNewFailure({ signalledMessage: message, message, retried: false }), false);
  assert.equal(isNewFailure({ signalledMessage: message, message, retried: true }), true);
  assert.equal(isNewFailure({ signalledMessage: message, message: 'Other', retried: false }), true);
});

test('a field with its error scrolls just above the keyboard', () => {
  assert.equal(scrollToReveal(500, 700), 0);
  assert.equal(scrollToReveal(698, 700), 14);
});

test('quantities use Indian grouping', () => {
  assert.equal(quantity(100092.75), '1,00,092.75');
  assert.equal(quantity(1234567), '12,34,567');
});
