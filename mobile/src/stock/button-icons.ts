// The icon, the gap after it (gap-1.5), the side padding (px-2) and the border, as the stock buttons draw them.
const iconRoom = 20 + 6;
const frameRoom = 2 * 8 + 2 * 1;

/** The icons show only while every label still fits on one line beside its icon; otherwise the labels keep the room. */
export function iconsFit(buttonWidth: number, labelWidths: number[]) {
  return labelWidths.every((labelWidth) => labelWidth + iconRoom + frameRoom <= buttonWidth);
}
