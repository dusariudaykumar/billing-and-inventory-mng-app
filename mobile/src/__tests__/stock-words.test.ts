import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  removeLimitText,
  runningLowText,
  stockBadgeText,
  stockNowText,
  stockStateText,
} from '../stock/stock-words.ts';

test('negative stock says how much is short, with the unit', () => {
  assert.equal(stockBadgeText(-600.25, 'Piece'), '600.25 pcs short');
  assert.equal(stockBadgeText(-4.245, 'KG'), '4.245 KG short');
});

test('zero stock is Out and positive low stock says what is left', () => {
  assert.equal(stockBadgeText(0, 'Piece'), 'Out');
  assert.equal(stockBadgeText(-0.0001, 'KG'), 'Out');
  assert.equal(stockBadgeText(4, 'Piece'), '4 pcs left');
  assert.equal(stockBadgeText(2.5, 'KG'), '2.5 KG left');
});

test('item screen badge', () => {
  assert.equal(stockStateText(-3), 'Out');
  assert.equal(stockStateText(0), 'Out');
  assert.equal(stockStateText(3), 'Running low');
});

test('remove refusal never shows a negative quantity', () => {
  assert.equal(removeLimitText(-600.25, 'Piece'), 'No stock to remove.');
  assert.equal(removeLimitText(0, 'KG'), 'No stock to remove.');
  assert.equal(removeLimitText(6, 'Piece'), 'Only 6 pcs in stock.');
});

test('running low count names the search scope', () => {
  assert.equal(runningLowText(7), '7 items are running\u00A0low');
  assert.equal(runningLowText(1), '1 item is running\u00A0low');
  assert.equal(runningLowText(7, 1), '1 of 7 running\u00A0low');
});

test('the Change stock line names the stock now, and says short below zero', () => {
  assert.equal(stockNowText(6, 'Piece'), '6 pcs in stock now');
  assert.equal(stockNowText(-6.375, 'Piece'), '6.375 pcs short now');
  assert.equal(stockNowText(2.5, 'KG'), '2.5 KG in stock now');
});
