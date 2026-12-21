import { money } from '../format.ts';

/** Amounts of one column, all with paise when any has paise, so their digits line up on the right. */
export function moneyColumn(amounts: number[]) {
  const texts = amounts.map(money);
  if (!texts.some((text) => text.includes('.'))) return texts;
  return texts.map((text) => (text.includes('.') ? text : text + '.00'));
}
