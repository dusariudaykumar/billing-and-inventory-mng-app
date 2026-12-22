import { rupeeDecimals } from '../numbers.ts';

// The text to keep after a keystroke, or null to refuse it. The rupees may have one digit more than the due,
// so the reason shows and the figure stays whole.
export function amountTyped(value: string, duePaise: number) {
  const text = value.replace(/,/g, '').replace(/^0+(?=\d)/, '');
  const [rupees, paise = ''] = text.split('.');
  const dueDigits = String(Math.floor(duePaise / 100)).length;
  return rupees.length > dueDigits + 1 || paise.length > rupeeDecimals ? null : text;
}
