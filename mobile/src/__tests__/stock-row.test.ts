import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item } from '../data/types.ts';
import type { Line } from '../bill/draft.ts';
import { billItems, stockLimit } from '../bill/stock-row.ts';

const sleeve = { _id: 'sleeve', name: 'Coupling sleeve R32' } as Item;
const shank = { _id: 'shank', name: 'Shank adaptor R32' } as Item;
const oil = { _id: 'oil', name: 'Hammer oil' } as Item;
const items = [sleeve, shank, oil];

function stock(item: Item, quantity = 1) {
  return { kind: 'stock', itemId: item._id, name: item.name, quantity } as Line;
}

test('a search keeps the next part available beside the editable bill', () => {
  const first = stock(shank);
  const second = stock(sleeve);
  const lines = [stock(oil), first];
  const matches = [sleeve, shank];
  assert.deepEqual(billItems(lines, matches, 'R32'), {
    available: [sleeve],
    visibleLines: [first, lines[0]],
  });
  const both = [...lines, second];
  assert.deepEqual(billItems(both, matches, 'R32'), {
    available: [],
    visibleLines: [second, first, lines[0]],
  });
  assert.deepEqual(both, [lines[0], first, second]);
  assert.deepEqual(billItems(lines, matches, 'R32').available, [sleeve]);
});

test('a matching older part appears first without changing invoice order or merging lines', () => {
  const lines = [stock(sleeve), stock(sleeve, 2), stock(oil)];
  assert.deepEqual(billItems(lines, [sleeve], 'sleeve').visibleLines, [
    lines[1],
    lines[0],
    lines[2],
  ]);
  assert.deepEqual(billItems(lines, items, ''), {
    available: [shank],
    visibleLines: [lines[2], lines[1], lines[0]],
  });
});

test('custom lines do not hide stock and the closest multi-word matches come first', () => {
  const custom = { kind: 'custom', name: shank.name } as Line;
  assert.deepEqual(billItems([custom], items, 'shank R32').available, [
    shank,
    sleeve,
    oil,
  ]);
  assert.deepEqual(billItems([custom], [], 'missing').visibleLines, [custom]);
});

test('a full page of selected parts does not hide the next available part', () => {
  const selected = Array.from({ length: 30 }, (_, index) => ({
    ...sleeve,
    _id: String(index),
  }));
  const page = [...selected, shank].slice(0, stockLimit(selected.length));
  const lines = selected.map((item) => stock(item));
  assert.deepEqual(billItems(lines, page, 'R32').available, [shank]);
});
