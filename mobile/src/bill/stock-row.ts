import type { Item } from '../data/types';
import type { Line } from './draft';

const pageSize = 30;

// Keep at least one result available even when every earlier match is already on the bill.
export function stockLimit(lineCount: number) {
  return (Math.floor(lineCount / pageSize) + 1) * pageSize;
}

export function billItems(lines: Line[], items: Item[], query: string) {
  const onBill = new Set(
    lines.flatMap((line) => (line.kind === 'stock' ? [line.itemId] : []))
  );
  const available = items.filter((item) => !onBill.has(item._id));
  // Keep the invoice and saved draft in entry order.
  const visibleLines = [...lines].reverse();
  if (query) {
    const matches = new Set(items.map((item) => item._id));
    const matchesSearch = (line: Line) =>
      line.kind === 'stock' && matches.has(line.itemId);
    visibleLines.sort(
      (a, b) => Number(matchesSearch(b)) - Number(matchesSearch(a))
    );

    // The server accepts any word. Show names containing every word first.
    const words = query.toLowerCase().split(/\s+/);
    const matchesAll = (item: Item) =>
      words.every((word) => item.name.toLowerCase().includes(word));
    available.sort((a, b) => Number(matchesAll(b)) - Number(matchesAll(a)));
  }
  return { available: available.slice(0, pageSize), visibleLines };
}
