import type { InvoiceStatus } from './data/types';

const rupees = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const date = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function toPaise(amount: number) {
  return Math.round((amount + Number.EPSILON) * 100);
}

export function money(amount: number) {
  const value = toPaise(amount);
  const paise = Math.abs(value % 100);
  const whole = rupees.format(Math.floor(Math.abs(value) / 100));
  return (
    (value < 0 ? '−₹' : '₹') +
    whole +
    (paise ? '.' + String(paise).padStart(2, '0') : '')
  );
}

export function formatDate(value: string | Date) {
  return date.format(new Date(value));
}

/** Keeps a short phrase, such as a date, on one line. */
export function unbroken(phrase: string) {
  return phrase.replaceAll(' ', '\u00A0');
}

/** Lets a code such as an invoice number wrap only after a "-", never inside a group of digits or letters. */
export function wrapAfterHyphens(code: string) {
  return code.replaceAll('-', '-\u200B');
}

/** Whether drawn lines of a code from wrapAfterHyphens broke anywhere but after a "-", so a group of digits was split. */
export function isSplitInsideGroup(lines: string[]) {
  return lines.slice(0, -1).some((line) => !/-\u200B?\s*$/.test(line));
}

/** The one way the app shows an invoice number: "#" first, wrapping only after a "-"; `spoken` is for screen readers. */
export function invoiceNumberText(invoiceNumber: string) {
  return { shown: '#' + wrapAfterHyphens(invoiceNumber), spoken: '#' + invoiceNumber };
}

export function indiaDay() {
  const indiaOffset = 330 * 60 * 1000;
  return new Date(Date.now() + indiaOffset).toISOString().slice(0, 10);
}

export function initials(name: string) {
  return name
    .split(' ')
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export const statusLabel: Record<InvoiceStatus, string> = {
  Paid: 'Paid',
  'Partially Paid': 'Partly paid',
  Unpaid: 'Not paid',
};

const amount = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });

export function isKg(units: string) {
  return units.toLowerCase() === 'kg';
}

export function unitLabel(units: string) {
  if (isKg(units)) return 'KG';
  return /^(piece|pcs)$/i.test(units) ? 'pcs' : units;
}

export function quantity(value: number) {
  return amount.format(Number(value.toFixed(3)));
}

export function pricePer(price: number, units: string) {
  const label = unitLabel(units);
  return money(price) + (label === 'pcs' ? ' each' : ' per ' + label);
}

/** Splits a formatted amount into its rupees and its paise part (".50", or "" for whole rupees). */
export function splitPaise(formatted: string) {
  const point = formatted.lastIndexOf('.');
  if (point === -1) return { rupees: formatted, paise: '' };
  return { rupees: formatted.slice(0, point), paise: formatted.slice(point) };
}

/** An amount rounded to whole rupees, for comparisons where paise add only noise. */
export function wholeRupees(amount: number) {
  return money(Math.round(toPaise(amount) / 100));
}

const clock = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});
const dayAndClock = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});

/** When the shown figures were loaded: the time alone if that was on today's India date, else the date too. */
export function figuresTime(loadedAt: number, today: string) {
  const loadedDay = new Date(loadedAt + 330 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  return loadedDay === today
    ? clock.format(loadedAt)
    : dayAndClock.format(loadedAt);
}
