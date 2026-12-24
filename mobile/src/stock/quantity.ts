import { unitLabel } from '../format.ts';

export const lowThreshold = 10;

export function isPieces(units: string) {
  return unitLabel(units) === 'pcs';
}

export function roundQuantity(value: number) {
  return Number(value.toFixed(3));
}
