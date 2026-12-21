import { quantity, unitLabel } from '../format.ts';

/** The list badge: "4 pcs left", "Out", or "600.25 pcs short" when sales ran past zero. */
export function stockBadgeText(value: number, units: string) {
  const unit = unitLabel(units);
  const rounded = Number(value.toFixed(3));
  if (rounded < 0) return quantity(-rounded) + ' ' + unit + ' short';
  if (rounded === 0) return 'Out';
  return quantity(rounded) + ' ' + unit + ' left';
}

/** The item screen's state badge. */
export function stockStateText(value: number) {
  return Number(value.toFixed(3)) <= 0 ? 'Out' : 'Running low';
}

/** The refusal under a Remove quantity that is more than the stock. */
export function removeLimitText(current: number, units: string) {
  const rounded = Number(current.toFixed(3));
  return rounded <= 0
    ? 'No stock to remove.'
    : 'Only ' + quantity(rounded) + ' ' + unitLabel(units) + ' in stock.';
}

/** "7 items are running low", or "1 of 7 running low" while a search filters the list; a no-break space keeps "running low" on one line. */
export function runningLowText(lowCount: number, shownCount?: number) {
  if (shownCount !== undefined) return shownCount + ' of ' + lowCount + ' running\u00A0low';
  return lowCount === 1
    ? '1 item is running\u00A0low'
    : lowCount + ' items are running\u00A0low';
}

/** The stock line under the item name on Change stock: "6 pcs in stock now", or "6.375 pcs short now" below zero. */
export function stockNowText(current: number, units: string) {
  const rounded = Number(current.toFixed(3));
  const unit = unitLabel(units);
  return rounded < 0
    ? quantity(-rounded) + ' ' + unit + ' short now'
    : quantity(rounded) + ' ' + unit + ' in stock now';
}
