import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  restoreLine,
  undoRemovalByAdding,
  withUnit,
} from '../bill/line-edits.ts';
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

test('adding a just-removed item brings its line back with the agreed price, place and saved data', () => {
  const agreed = {
    ...stock('b', '2'),
    price: 95000,
    saved: { itemId: '2', amount: 950 },
  } as Line;
  const lines = [stock('a', '1'), stock('c', '3')];
  assert.deepEqual(undoRemovalByAdding(lines, '2', { line: agreed, index: 1 }), [
    lines[0],
    agreed,
    lines[1],
  ]);
});

test('adding is a normal add when it cannot undo a removal', () => {
  const lines = [stock('a', '1')];
  const removed = { line: stock('b', '2'), index: 0 };
  assert.equal(undoRemovalByAdding(lines, '2', null), null, 'Undo has run out');
  assert.equal(undoRemovalByAdding(lines, '9', removed), null, 'another item');
  assert.equal(
    undoRemovalByAdding([stock('new', '2')], '2', removed),
    null,
    'the item is on the bill again'
  );
  const custom = { ...stock('b', '2'), kind: 'custom' } as Line;
  assert.equal(
    undoRemovalByAdding(lines, '2', { line: custom, index: 0 }),
    null,
    'a custom line is not the stock item'
  );
});

test('a measured count keeps its unit on the same line', () => {
  assert.equal(withUnit('3.125', 'm'), '3.125\u00a0m');
  assert.equal(withUnit('12.345', 'KG'), '12.345\u00a0KG');
});

test('pieces show the bare count', () => {
  assert.equal(withUnit('4', 'pcs'), '4');
  assert.equal(withUnit('4', ''), '4');
});
