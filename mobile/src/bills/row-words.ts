const phoneText = /^\+?[\d\s-]*\d[\d\s-]*$/;

/** The customer's phone when a search found the bill by that phone and not by its number. */
export function matchedPhone(
  search: string,
  invoiceNumber: string,
  phone: string | undefined
) {
  const text = search.trim();
  if (!phone || !phoneText.test(text) || invoiceNumber.includes(text)) {
    return null;
  }
  // The server drops +91 the same way, since most phones are saved without it.
  const digits = (text.startsWith('+91') ? text.slice(3) : text).replace(
    /\D/g,
    ''
  );
  return digits && phone.replace(/\D/g, '').includes(digits) ? phone : null;
}

/** How many leading parts fit in the width; the first part always shows. */
export function partsThatFit(available: number, widths: number[]) {
  let used = 0;
  let count = 0;
  for (const width of widths) {
    if (count > 0 && used + width > available) break;
    used += width;
    count += 1;
  }
  return count;
}

/** The day total label: during a search it still totals every bill of that day, so it says so. */
export function dayTotalLabel(dayLabel: string, searching: boolean) {
  if (!searching) return '';
  if (dayLabel === 'Today') return 'All bills today';
  if (dayLabel === 'Yesterday') return 'All bills yesterday';
  return 'All bills that day';
}

/**
 * Whether a name, laid out beside its amount, reads badly and should take the full width instead:
 * more lines than allowed, a word broken across lines, or one lone word on line 1 with more to follow.
 */
export function nameNeedsFullWidth(lines: string[], maxLinesBeside: number) {
  if (lines.length > maxLinesBeside) return true;
  const brokenWord = lines
    .slice(0, -1)
    .some((line) => !/\s$/.test(line) && !/[-/]$/.test(line));
  const loneFirstWord =
    lines.length > 1 && lines[0].trim().split(/\s+/).length === 1;
  return brokenWord || loneFirstWord;
}
