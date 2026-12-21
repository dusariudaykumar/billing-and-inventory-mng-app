import assert from 'node:assert/strict';
import { test } from 'node:test';
import { peekGap } from '../bill/peek.ts';

const row = { inset: 20, gap: 8 };

test('keeps the gap when the third chip already peeks', () => {
  assert.equal(peekGap([175, 111, 143], 360, row), 8);
});

test('keeps the gap when every chip fits', () => {
  assert.equal(peekGap([100, 80, 90], 411, row), 8);
});

test('widens the gap when a chip is cut by only a few dp', () => {
  const gap = peekGap([216, 121, 172], 360, row);
  assert.ok(gap > 8);
  const end = 20 + 216 + gap + 121;
  assert.ok(end - 360 >= 24 && 360 - (end - 121) >= 24);
});
