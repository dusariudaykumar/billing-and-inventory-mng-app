import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actionGap } from '../customers/action-gap.ts';

const inset = 20;

test('chips that fit end inside the page margin with the usual gap', () => {
  assert.equal(actionGap([100, 80, 100], 360, { inset, gap: 8 }), 8);
});

test('a last chip that would end 2 dp from the screen edge is pushed out to a clear peek', () => {
  // New bill 112, Call 86, WhatsApp 126 at 360 dp: with gap 8 WhatsApp ends at 358.
  const gap = actionGap([112, 86, 126], 360, { inset, gap: 8 });
  const end = inset + 112 + 86 + 126 + 2 * gap;
  assert.ok(end - 360 >= 24 || end <= 340, 'gap ' + gap + ' ends at ' + end);
});
