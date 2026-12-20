export function stockUnit(units: string) {
  if (/^(pcs?|pieces?)$/i.test(units)) return 'pcs';
  return units.toLowerCase() === 'kg' ? 'KG' : units;
}

export function stockQuantity(value: number) {
  return Math.round(value * 1000) / 1000;
}

export function quantityError(text: string, unit: string) {
  const pieces = unit === 'pcs';
  const pattern = pieces ? /^\d+$/ : /^(?:\d+|\d*\.\d{1,3})$/;
  if (!pattern.test(text) || Number(text) > Number.MAX_SAFE_INTEGER / 1000) {
    return pieces
      ? 'Enter a whole number of pieces.'
      : 'Enter a quantity with up to three decimal places.';
  }
}
