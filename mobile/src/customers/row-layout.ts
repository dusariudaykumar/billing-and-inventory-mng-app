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

// Average dp per letter of the 14 sp hint label at font scale 1.
const labelLetter = 7.5;

/** Whether every total fits on one line with its label (label left, value right); the card is `width` wide. */
export function totalsFitBesideLabels(
  rows: { name: string; value: string }[],
  width: number,
  fontScale: number
) {
  const rowPadding = 32;
  const gap = 12;
  return rows.every(
    (row) =>
      (row.name.length * labelLetter + amountWidth(row.value)) * fontScale +
        gap +
        rowPadding <=
      width
  );
}
