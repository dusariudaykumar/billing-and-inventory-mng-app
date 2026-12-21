// Bills are dated in Indian time, as Home and the Bills list show them, whatever zone the phone is set to.
// No imports: the unit tests run this file directly in Node.
const indiaOffset = 330 * 60 * 1000;

export const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthsLong = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** A calendar day in India; month counts from 0, as in Date. */
export type ShopDay = { year: number; month: number; day: number };

export function shopDay(date: Date): ShopDay {
  const india = new Date(date.getTime() + indiaOffset);
  return { year: india.getUTCFullYear(), month: india.getUTCMonth(), day: india.getUTCDate() };
}

/** Also rolls a day past the month's end into the next month, as Date does. */
export function addShopDays(day: ShopDay, count: number): ShopDay {
  return shopDay(new Date(Date.UTC(day.year, day.month, day.day + count) - indiaOffset));
}

export function compareShopDays(a: ShopDay, b: ShopDay) {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

export function sameShopDay(a: ShopDay, b: ShopDay) {
  return compareShopDays(a, b) === 0;
}

export function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** 0 for Sunday. */
export function weekdayOf(day: ShopDay) {
  return new Date(Date.UTC(day.year, day.month, day.day)).getUTCDay();
}

/** The bill time moved to another day: today takes the current time, an earlier day keeps the time of day. */
export function moveToShopDay(iso: string, day: ShopDay, now = new Date()): string {
  if (sameShopDay(day, shopDay(now))) return now.toISOString();
  const india = new Date(new Date(iso).getTime() + indiaOffset);
  const moment =
    Date.UTC(
      day.year,
      day.month,
      day.day,
      india.getUTCHours(),
      india.getUTCMinutes(),
      india.getUTCSeconds(),
      india.getUTCMilliseconds()
    ) - indiaOffset;
  return new Date(moment).toISOString();
}
