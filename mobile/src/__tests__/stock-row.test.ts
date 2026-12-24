import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Line } from '../bill/draft.ts';
import { stockRowControl } from '../bill/stock-row.ts';

function line(
  kind: Line['kind'],
  itemId: string,
  units: string,
  quantity: number
) {
  return {
    kind,
    key: `${kind}-${itemId}-${quantity}`,
    itemId,
    name: 'Button bit',
    units,
    price: 185000,
    quantity,
  } as Line;
}

test('an item that is not on the bill offers Add', () => {
  assert.deepEqual(stockRowControl('45mm', []), { control: 'add' });
  assert.deepEqual(
    stockRowControl('45mm', [line('stock', '51mm', 'Piece', 2)]),
    { control: 'add' }
  );
});

test('an item sold by the piece shows the stepper for its line', () => {
  const pieces = line('stock', '45mm', 'Piece', 3);
  assert.deepEqual(
    stockRowControl('45mm', [line('stock', '51mm', 'Piece', 2), pieces]),
    { control: 'stepper', line: pieces }
  );
});

test('an item sold by KG or another measure shows its quantity', () => {
  for (const units of ['KG', 'kg', 'm']) {
    const measured = line('stock', 'grease', units, 1.5);
    assert.deepEqual(stockRowControl('grease', [measured]), {
      control: 'quantity',
      line: measured,
    });
  }
});

test('a custom item or service never counts as the stock item', () => {
  const lines = [
    line('custom', '45mm', 'Piece', 1),
    line('service', '45mm', '', 0),
  ];
  assert.deepEqual(stockRowControl('45mm', lines), { control: 'add' });
});

test('the row stays on the line it shows when an old bill has the item twice', () => {
  const first = line('stock', '45mm', 'Piece', 1);
  const second = line('stock', '45mm', 'Piece', 4);
  assert.equal(stockRowControl('45mm', [first, second]).line, first);
});

test('a removed line brings Add back', () => {
  const lines = [line('stock', '45mm', 'Piece', 1)];
  assert.equal(stockRowControl('45mm', lines).control, 'stepper');
  assert.equal(stockRowControl('45mm', lines.slice(1)).control, 'add');
});
