import type { Invoice } from '../data/types';
import { money } from '../format.ts';

function hasStockLines(bill: Pick<Invoice, 'items'>) {
  return bill.items.some((line) => !line.isCustomService);
}

/** The Delete bill body: what changes that the bill screen does not show, then the warning. */
export function deleteBillBody(
  bill: Pick<Invoice, 'items' | 'dueAmount'>
) {
  const stock = hasStockLines(bill);
  const due = bill.dueAmount > 0 ? money(bill.dueAmount) : null;
  const change =
    stock && due
      ? "Its items go back to stock, and the customer's due goes down by " +
        due +
        '. '
      : stock
        ? 'Its items go back to stock. '
        : due
          ? "The customer's due goes down by " + due + '. '
          : '';
  return change + 'You cannot undo this.';
}

/** The Delete bill row hint; a bill of only service or custom lines returns no stock, so it has none. */
export function deleteBillHint(bill: Pick<Invoice, 'items'>) {
  return hasStockLines(bill) ? 'Stock for its items goes back' : undefined;
}

export function billDeletedToast(bill: Pick<Invoice, 'items'>) {
  return hasStockLines(bill) ? 'Bill deleted. Stock updated.' : 'Bill deleted.';
}
