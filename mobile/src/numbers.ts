// Every typed amount and quantity in the app is read here, so a field never accepts what another refuses.
// No imports: the unit tests run this file directly in Node.

export type NumberReading =
  | { value: number; error?: undefined }
  | { value?: undefined; error: string };

type NumberRule = {
  noun: 'amount' | 'quantity';
  decimals: number;
  aboveZero: boolean;
  most?: { units: number; error: string };
};

// The server (lib/bill-limits.ts) refuses past these maximums with the same sentences.
const mostPricePaise = 9_99_99_999_99;
const mostQuantity = 1_00_000;
const mostBillTotalPaise = 999_99_99_999_99;

// Amounts are saved in paise, so a rupee figure has at most two digits after the point.
export const rupeeDecimals = 2;

// Paise and stock milligrams are saved as integers; past this they lose precision.
const largestSafe = Number.MAX_SAFE_INTEGER;

function readNumber(text: string, rule: NumberRule): NumberReading {
  const cleaned = text.replace(/,/g, '').trim();
  if (!cleaned) return { error: `Enter ${article(rule.noun)}.` };
  const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec(cleaned);
  if (!match || !(match[2] || match[3])) {
    return { error: 'Enter numbers only.' };
  }
  const [, minus, whole, fraction = ''] = match;
  const digits = fraction.replace(/0+$/, '');
  const isZero = !/[1-9]/.test(whole + fraction);
  if (minus && !isZero) {
    return { error: `The ${rule.noun} cannot be less than zero.` };
  }
  if (rule.decimals === 0 && digits) {
    return { error: 'Pieces must be a whole number.' };
  }
  if (digits.length > rule.decimals) {
    return { error: `Use at most ${rule.decimals} digits after the point.` };
  }
  if (isZero && rule.aboveZero) {
    return { error: `Enter ${article(rule.noun)} above zero.` };
  }
  const units =
    Number(whole || '0') * 10 ** rule.decimals +
    Number(digits.padEnd(rule.decimals, '0') || '0');
  if (rule.most && units > rule.most.units) return { error: rule.most.error };
  if (units > largestSafe) {
    return { error: `That ${rule.noun} is too large to save.` };
  }
  return { value: units };
}

function article(noun: NumberRule['noun']) {
  return noun === 'amount' ? 'an amount' : 'a quantity';
}

/** Reads rupees as typed ("1,250.5") into exact paise (125050). */
export function readPaise(
  text: string,
  { aboveZero }: { aboveZero: boolean }
): NumberReading {
  return readNumber(text, { noun: 'amount', decimals: rupeeDecimals, aboveZero });
}

/** A unit price in rupees, read into paise and held to the server's maximum. */
export function readPrice(
  text: string,
  { aboveZero }: { aboveZero: boolean }
): NumberReading {
  return readNumber(text, {
    noun: 'amount',
    decimals: rupeeDecimals,
    aboveZero,
    most: {
      units: mostPricePaise,
      error: 'The price can be at most ₹9,99,99,999.99.',
    },
  });
}

/** Pieces are whole; every other unit (KG, metres, litres) takes up to 3 decimals. */
export function readQuantity(
  text: string,
  { pieces, aboveZero }: { pieces: boolean; aboveZero: boolean }
): NumberReading {
  const decimals = pieces ? 0 : 3;
  const read = readNumber(text, {
    noun: 'quantity',
    decimals,
    aboveZero,
    most: {
      units: mostQuantity * 10 ** decimals,
      error: 'The quantity can be at most 1,00,000.',
    },
  });
  return read.error === undefined
    ? { value: read.value / 10 ** decimals }
    : read;
}

/** The stock an item would have after Change stock adds to it. */
export function stockAfterAddingError(stockAfter: number) {
  return stockAfter > mostQuantity
    ? 'Stock can be at most 1,00,000.'
    : undefined;
}

export function billTotalError(totalPaise: number) {
  return totalPaise > mostBillTotalPaise
    ? 'The bill total can be at most ₹9,99,99,99,999.99.'
    : undefined;
}

/** Shows typed rupees with Indian grouping ("2891114910.25" as "28,91,14,910.25"); other text stays as typed. */
export function groupIndian(text: string) {
  const match = /^(\d+)(\.\d*)?$/.exec(text.replace(/,/g, ''));
  if (!match) return text;
  const [, whole, fraction = ''] = match;
  if (whole.length <= 3) return whole + fraction;
  const head = whole.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',');
  return head + ',' + whole.slice(-3) + fraction;
}

/** The text a rupee field shows after a keystroke: grouped, or the text before it when the keystroke adds a second point or a third decimal. */
export function rupeesTyped(typed: string, before: string) {
  const [, fraction, ...extraPoints] = typed.replace(/,/g, '').split('.');
  const isRefused = extraPoints.length > 0 || (fraction?.length ?? 0) > rupeeDecimals;
  return isRefused ? before : groupIndian(typed);
}

/** Paise as the text a rupee field starts with: 125000 as "1250", 125050 as "1250.50". */
export function rupeesText(paise: number) {
  return paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100);
}
