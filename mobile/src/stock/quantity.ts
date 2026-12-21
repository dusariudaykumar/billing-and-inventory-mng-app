import { unitLabel } from '@/format';

export const lowThreshold = 10;

export function isPieces(units: string) {
  return unitLabel(units) === 'pcs';
}

// The server keeps stock in milligrams, so a larger number loses precision.
const largest = Number.MAX_SAFE_INTEGER / 1000;

export function quantityError(text: string, units: string) {
  const pieces = isPieces(units);
  const pattern = pieces ? /^\d+$/ : /^\d+(\.\d{1,3})?$/;
  if (pattern.test(text) && Number(text) <= largest) return undefined;
  return pieces
    ? 'Enter a whole number of pieces.'
    : 'Enter a quantity with up to three decimal places.';
}

export function roundQuantity(value: number) {
  return Number(value.toFixed(3));
}
