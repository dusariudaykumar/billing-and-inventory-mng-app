// The unit tests run this file directly in Node, so its runtime imports are relative with the extension.
import { isPieces } from '../stock/quantity.ts';
import type { Line, StockLine } from './draft';

export type StockRowControl =
  | { control: 'add'; line?: undefined }
  | { control: 'stepper' | 'quantity'; line: StockLine };

/** What a stock item's row offers: Add, or the quantity of the line it already has on the bill. */
export function stockRowControl(itemId: string, lines: Line[]): StockRowControl {
  const line = lines.find(
    (candidate): candidate is StockLine =>
      candidate.kind === 'stock' && candidate.itemId === itemId
  );
  if (!line) return { control: 'add' };
  return { control: isPieces(line.units) ? 'stepper' : 'quantity', line };
}
