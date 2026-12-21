// No imports: the unit tests run this file directly in Node.

const minPeek = 24;

function peeks(widths: number[], viewport: number, inset: number, gap: number) {
  let start = inset;
  for (const width of widths) {
    const end = start + width;
    if (end > viewport) {
      return viewport - start >= minPeek && end - viewport >= minPeek;
    }
    start = end + gap;
  }
  return true;
}

/**
 * The gap between chips in a sideways row, closest to `gap`, at which all chips fit or the last one
 * on screen is cut with at least 24 dp showing and 24 dp hidden, so the user sees more exists.
 */
export function peekGap(
  widths: number[],
  viewport: number,
  { inset, gap }: { inset: number; gap: number }
) {
  for (let change = 0; change <= 3 * gap; change++) {
    for (const candidate of [gap + change, gap - change]) {
      if (candidate >= gap / 2 && peeks(widths, viewport, inset, candidate)) {
        return candidate;
      }
    }
  }
  return gap;
}
