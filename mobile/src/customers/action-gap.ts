// No imports: the unit tests run this file directly in Node.

const minPeek = 24;

function isClear(widths: number[], viewport: number, inset: number, gap: number) {
  let start = inset;
  for (const width of widths) {
    const end = start + width;
    // A chip that crosses the page margin must be clearly cut by the screen edge: 24 dp shown and 24 dp hidden.
    if (end > viewport - inset) {
      return viewport - start >= minPeek && end - viewport >= minPeek;
    }
    start = end + gap;
  }
  return true;
}

/** The gap closest to `gap` at which every chip ends inside the page margin, or the last one on screen is clearly cut. */
export function actionGap(
  widths: number[],
  viewport: number,
  { inset, gap }: { inset: number; gap: number }
) {
  for (let change = 0; change <= 3 * gap; change++) {
    for (const candidate of [gap + change, gap - change]) {
      if (candidate >= gap / 2 && isClear(widths, viewport, inset, candidate)) {
        return candidate;
      }
    }
  }
  return gap;
}
