// No imports: the unit tests run this file directly in Node.

/** 0: initials, amount beside the name. 1: no initials. 2: amount on a line of its own. */
export type CustomerRowStep = 0 | 1 | 2;

const avatarRoom = 42 + 12;
const amountGap = 12;
// About 12 letters of the 16 sp name label at font scale 1.
const shortestNameLine = 12 * 9.5;
// Words do not fill a line to its end; allow for the gap a wrap leaves.
const wrapWaste = 1.15;

/**
 * The first layout that keeps the whole name in two lines beside the amount, with at least 12 letters a line.
 * Measured at `step`: `nameWidth` is the name's box then, `textWidth` the sum of its line widths.
 */
export function fitCustomerRow({
  step,
  nameWidth,
  textWidth,
  amountWidth,
  fontScale,
}: {
  step: CustomerRowStep;
  nameWidth: number;
  textWidth: number;
  amountWidth: number;
  fontScale: number;
}): CustomerRowStep {
  const extraRoom = [0, avatarRoom, avatarRoom + amountWidth + amountGap];
  const widthAt = (candidate: CustomerRowStep) =>
    nameWidth - extraRoom[step] + extraRoom[candidate];
  // Going back to an earlier layout needs 10% to spare, so a row never flips between two.
  const fits = (candidate: CustomerRowStep) => {
    const spare = candidate < step ? 1.1 : 1;
    return (
      widthAt(candidate) >= shortestNameLine * fontScale * spare &&
      textWidth * wrapWaste * spare <= 2 * widthAt(candidate)
    );
  };
  for (const candidate of [0, 1] as const) {
    if (fits(candidate)) return candidate;
  }
  return 2;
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
