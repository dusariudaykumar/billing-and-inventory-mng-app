// Only type imports: the unit tests run this file directly in Node.
import type { Line } from './draft';

export type RemovedLine = { line: Line; index: number };

/** Puts a removed line back in its old place, unless it, or the same stock item, is on the bill again. */
export function restoreLine(lines: Line[], removed: RemovedLine): Line[] {
  const { line, index } = removed;
  const isBack = lines.some(
    (candidate) =>
      candidate.key === line.key ||
      (line.kind === 'stock' &&
        candidate.kind === 'stock' &&
        candidate.itemId === line.itemId)
  );
  if (isBack) return lines;
  const next = [...lines];
  next.splice(Math.min(index, next.length), 0, line);
  return next;
}

/** Adding a stock item whose removal can still be undone is that Undo; null when Add must do its normal work. */
export function undoRemovalByAdding(
  lines: Line[],
  itemId: string,
  removed: RemovedLine | null
): Line[] | null {
  if (removed?.line.kind !== 'stock' || removed.line.itemId !== itemId)
    return null;
  const restored = restoreLine(lines, removed);
  return restored === lines ? null : restored;
}

/** A measured count keeps its unit, joined by a no-break space; pieces show the bare count. */
export function withUnit(count: string, unit: string) {
  return unit && unit !== 'pcs' ? count + '\u00a0' + unit : count;
}
