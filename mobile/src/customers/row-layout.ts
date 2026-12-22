// No imports: the unit tests run this file directly in Node.

/** Where the amount goes: beside the name on line 1, or on a line of its own under the detail. */
export type AmountPlace = 'beside' | 'below';

// About 12 letters of the 16 sp name label at font scale 1.
const shortestNameLine = 12 * 9.5;

/**
 * Measured with the amount beside the name: the amount moves below when the name needs a third line
 * or its line would hold fewer than about 12 letters.
 */
export function placeCustomerAmount({
  nameLines,
  nameWidth,
  fontScale,
}: {
  nameLines: number;
  nameWidth: number;
  fontScale: number;
}): AmountPlace {
  return nameLines > 2 || nameWidth < shortestNameLine * fontScale
    ? 'below'
    : 'beside';
}

const amountGap = 12;
// Words do not fill a line to its end; allow for the room a wrap leaves.
const wrapWaste = 1.15;

/** Measured with the amount below: whether the name would likely take two lines or fewer beside the amount. */
export function mayFitBeside({
  textWidth,
  nameWidth,
  amountWidth,
  fontScale,
}: {
  textWidth: number;
  nameWidth: number;
  amountWidth: number;
  fontScale: number;
}) {
  const besideWidth = nameWidth - amountWidth - amountGap;
  return (
    besideWidth >= shortestNameLine * fontScale &&
    textWidth * wrapWaste <= 2 * besideWidth
  );
}

/** A customer total measured on one line: its label and its value, in dp. */
export type MeasuredTotal = { labelWidth: number; valueWidth: number };

/** Three equal tiles when every label and value fits its tile on one line; otherwise rows of label and value. */
export function totalsFitInColumns(totals: MeasuredTotal[], width: number) {
  const tileGap = 8;
  const tilePadding = 24;
  const tileWidth = (width - tileGap * (totals.length - 1)) / totals.length;
  return totals.every(
    (total) => Math.max(total.labelWidth, total.valueWidth) + tilePadding <= tileWidth
  );
}

/** Whether every total fits on one line with its label (label left, value right); the card is `width` wide. */
export function totalsFitBesideLabels(totals: MeasuredTotal[], width: number) {
  const rowPadding = 32;
  const gap = 12;
  return totals.every(
    (total) => total.labelWidth + gap + total.valueWidth + rowPadding <= width
  );
}

/** Whether Take payment fits beside an invoice number with every group of the number whole on its line. */
export function paymentFitsBesideNumber({
  groupWidths,
  rowWidth,
  paymentWidth,
}: {
  groupWidths: number[];
  rowWidth: number;
  paymentWidth: number;
}) {
  const gap = 12;
  return Math.max(...groupWidths) <= rowWidth - paymentWidth - gap;
}
