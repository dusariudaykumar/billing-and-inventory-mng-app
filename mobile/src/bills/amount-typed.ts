/**
 * The amount text to keep after a keystroke, or null to refuse it: commas and leading zeros go,
 * and each part may have one digit more than it can hold, so the reason shows and the figure stays whole.
 */
export function amountTyped(value: string, duePaise: number) {
  const text = value.replace(/,/g, '').replace(/^0+(?=\d)/, '');
  const [rupees, paise = ''] = text.split('.');
  const dueDigits = String(Math.floor(duePaise / 100)).length;
  return rupees.length > dueDigits + 1 || paise.length > 3 ? null : text;
}
