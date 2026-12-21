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
