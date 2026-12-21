import type { Invoice } from '../data/types';
import { money } from '../format.ts';

/** The Delete bill body: what changes that the bill screen does not show, then the warning. */
export function deleteBillBody(
  bill: Pick<Invoice, 'items' | 'dueAmount'>
) {
  const hasStockLines = bill.items.some((line) => !line.isCustomService);
  const due = bill.dueAmount > 0 ? money(bill.dueAmount) : null;
  const change =
    hasStockLines && due
      ? "Its items go back to stock, and the customer's due goes down by " +
        due +
        '. '
      : hasStockLines
        ? 'Its items go back to stock. '
        : due
          ? "The customer's due goes down by " + due + '. '
          : '';
  return change + 'You cannot undo this.';
}
