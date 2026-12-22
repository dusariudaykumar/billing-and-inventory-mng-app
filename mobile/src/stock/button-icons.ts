// The icon and the gap after it (gap-1.5), and the side padding (px-2), as the stock buttons draw them.
const iconRoom = 20 + 6;
const sidePadding = 2 * 8;

export type ButtonLabel = { width: number; hasBorder: boolean };

/** The icons show only while every label still fits on one line beside its icon; otherwise the labels keep the room. */
export function iconsFit(buttonWidth: number, labels: ButtonLabel[]) {
  return labels.every(
    ({ width, hasBorder }) => width + iconRoom + sidePadding + (hasBorder ? 2 : 0) <= buttonWidth
  );
}
