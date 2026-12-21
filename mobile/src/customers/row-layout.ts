// No imports: the unit tests run this file directly in Node.

const avatarWidth = 42;
const gap = 12;
// Average dp per letter at font scale 1: the 16 sp name label and the 14 sp hint line.
const nameLetter = 8.5;
const hintLetter = 7.2;
const shortestName = 12;

export type CustomerRowLayout = {
  /** Show the initials; dropped first when the text needs the room. */
  avatar: boolean;
  /** Put the amount on its own line under the name and detail. */
  amountBelow: boolean;
};

/** Keeps at least 12 letters of the name beside the amount, and the detail line whole, before it gives up the initials and then the amount's place on line 1. */
export function customerRowLayout({
  rowWidth,
  amountWidth,
  dueWordWidth,
  detail,
  fontScale,
}: {
  rowWidth: number;
  amountWidth: number;
  dueWordWidth: number;
  detail: string;
  fontScale: number;
}): CustomerRowLayout {
  const nameRoom = shortestName * nameLetter * fontScale;
  const detailRoom = detail.length * hintLetter * fontScale;
  const fits = (textWidth: number) =>
    textWidth - amountWidth - gap >= nameRoom &&
    textWidth - dueWordWidth - gap >= detailRoom;
  if (fits(rowWidth - avatarWidth - gap)) return { avatar: true, amountBelow: false };
  if (fits(rowWidth)) return { avatar: false, amountBelow: false };
  return { avatar: false, amountBelow: true };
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
