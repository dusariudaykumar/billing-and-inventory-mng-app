const phoneText = /^\+?[\d\s-]*\d[\d\s-]*$/;

/** The customer's phone when a search found the bill by that phone and not by its number. */
export function matchedPhone(
  search: string,
  invoiceNumber: string,
  phone: string | undefined,
) {
  const text = search.trim();
  if (!phone || !phoneText.test(text) || invoiceNumber.includes(text)) {
    return null;
  }
  // The server drops +91 the same way, since most phones are saved without it.
  const digits = (text.startsWith('+91') ? text.slice(3) : text).replace(
    /\D/g,
    '',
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
  return dayLabel === 'Today' ? 'All bills today ' : 'All bills that day ';
}
