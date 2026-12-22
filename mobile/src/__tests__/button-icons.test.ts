import assert from 'node:assert/strict';
import { test } from 'node:test';
import { iconsFit } from '../stock/button-icons.ts';

const addStock = (width: number) => ({ width, hasBorder: false });
const remove = (width: number) => ({ width, hasBorder: true });

test('the stock buttons keep their icons while both labels fit beside them', () => {
  assert.equal(iconsFit(136, [addStock(94), remove(76)]), true);
});

test('the icons give way when one label would touch the button edge', () => {
  assert.equal(iconsFit(136, [addStock(107), remove(88)]), false);
  assert.equal(iconsFit(136, [addStock(80), remove(93)]), false);
});
