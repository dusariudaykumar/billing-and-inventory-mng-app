// No imports: the unit tests run this file directly in Node.

/** 0: initials, amount beside the name. 1: no initials. 2: amount on a line of its own. */
export type CustomerRowStep = 0 | 1 | 2;

// About 12 letters of the 16 sp name label at font scale 1.
const shortestNameLine = 12 * 9.5;

/** Moves to the next layout while the name needs more than two lines, a name line holds under 12 letters, or the detail wraps. */
export function nextCustomerRowStep(
  step: CustomerRowStep,
  {
    nameLines,
    nameWidth,
    detailLines,
    fontScale,
  }: { nameLines: number; nameWidth: number; detailLines: number; fontScale: number }
): CustomerRowStep {
  if (step === 2) return 2;
  const crowded =
    nameLines > 2 || nameWidth < shortestNameLine * fontScale || detailLines > 1;
  return crowded ? ((step + 1) as CustomerRowStep) : step;
}

// Average dp per figure and per comma or point of a 17 sp amount at font scale 1.
const amountFigure = 9.5;
const amountPunctuation = 4.5;

function amountWidth(value: string) {
  let width = 0;
  for (const character of value) {
    width += character === ',' || character === '.' ? amountPunctuation : amountFigure;
  }
  return width;
}

/** Whether the customer totals fit as three equal tiles; otherwise they show as rows of label and value. */
export function totalsFitInColumns(values: string[], width: number, fontScale: number) {
  const tileGap = 8;
  const tilePadding = 24;
  const tileWidth = (width - tileGap * (values.length - 1)) / values.length;
  const widest = Math.max(...values.map(amountWidth));
  return widest * fontScale + tilePadding <= tileWidth;
}
