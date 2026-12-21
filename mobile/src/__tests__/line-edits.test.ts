import assert from 'node:assert/strict';
import { test } from 'node:test';
import { restoreLine, withUnit } from '../bill/line-edits.ts';
import type { Line } from '../bill/draft.ts';

function stock(key: string, itemId: string): Line {
  return {
    kind: 'stock',
    key,
    itemId,
    name: 'Hammer ' + key,
    units: 'Piece',
    price: 100,
    quantity: 1,
  } as Line;
}

test('undo puts the line back in its old place', () => {
  const lines = [stock('a', '1'), stock('c', '3')];
  const restored = restoreLine(lines, { line: stock('b', '2'), index: 1 });
  assert.deepEqual(
    restored.map((line) => line.key),
    ['a', 'b', 'c']
  );
});

test('undo after more lines were removed puts the line at the end', () => {
  const restored = restoreLine([stock('a', '1')], {
    line: stock('d', '4'),
    index: 3,
  });
  assert.deepEqual(
    restored.map((line) => line.key),
    ['a', 'd']
  );
});

test('undo does not add a stock item that is on the bill again', () => {
  const lines = [stock('a', '1'), stock('new', '2')];
  assert.equal(restoreLine(lines, { line: stock('b', '2'), index: 0 }), lines);
});

test('a measured count keeps its unit on the same line', () => {
  assert.equal(withUnit('3.125', 'm'), '3.125\u00a0m');
  assert.equal(withUnit('12.345', 'KG'), '12.345\u00a0KG');
});

test('pieces show the bare count', () => {
  assert.equal(withUnit('4', 'pcs'), '4');
  assert.equal(withUnit('4', ''), '4');
});
