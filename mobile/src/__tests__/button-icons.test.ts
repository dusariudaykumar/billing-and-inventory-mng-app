import assert from 'node:assert/strict';
import { test } from 'node:test';
import { iconsFit } from '../stock/button-icons.ts';

test('the stock buttons keep their icons while both labels fit beside them', () => {
  assert.equal(iconsFit(148, [80, 66]), true);
});

test('the icons give way when one label would touch the button edge', () => {
  assert.equal(iconsFit(136, [104, 86]), false);
  assert.equal(iconsFit(136, [92, 86]), true);
});
