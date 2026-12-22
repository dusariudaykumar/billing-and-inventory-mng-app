import type { BillPage } from '@/data/types';

type Bill = BillPage['sales'][number];
type Day = BillPage['dayTotals'][number];
export type BillRow =
  | { type: 'day'; id: string; day: Day }
  | { type: 'bill'; id: string; bill: Bill; first: boolean; last: boolean };

const india = 'Asia/Kolkata';
const dayMonth = new Intl.DateTimeFormat('en-IN', {
  timeZone: india,
  day: 'numeric',
  month: 'short',
});
const dayMonthYear = new Intl.DateTimeFormat('en-IN', {
  timeZone: india,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const yearOnly = new Intl.DateTimeFormat('en-IN', {
  timeZone: india,
  year: 'numeric',
});
const weekday = new Intl.DateTimeFormat('en-IN', {
  timeZone: india,
  weekday: 'long',
});
const time = new Intl.DateTimeFormat('en-IN', {
  timeZone: india,
  hour: 'numeric',
  minute: '2-digit',
});

function calendarDate(value: Date) {
  const isThisYear = yearOnly.format(value) === yearOnly.format(new Date());
  return (isThisYear ? dayMonth : dayMonthYear).format(value);
}

export function billDate(value: string) {
  const invoiceDate = new Date(value);
  return calendarDate(invoiceDate) + ', ' + time.format(invoiceDate);
}

/** When shown figures were loaded: the time alone today, else the date and time. */
export function shownTime(timestamp: number) {
  if (dayKey(timestamp) === dayKey(Date.now())) return time.format(timestamp);
  return billDate(new Date(timestamp).toISOString());
}

function dayKey(timestamp: number) {
  // The API groups invoices at midnight in India (UTC+05:30).
  return new Date(timestamp + 330 * 60000).toISOString().slice(0, 10);
}

export function dayLabel(day: string) {
  const now = Date.now();
  if (day === dayKey(now)) return 'Today';
  if (day === dayKey(now - 86400000)) return 'Yesterday';
  const date = new Date(day);
  return weekday.format(date) + ', ' + calendarDate(date);
}

export function groupBills(pages: BillPage[]) {
  const seen = new Set<string>();
  const rows: BillRow[] = [];
  let previousDay: string | undefined;
  for (const { sales, dayTotals } of pages) {
    for (const bill of sales) {
      if (seen.has(bill._id)) continue;
      seen.add(bill._id);
      const id = dayKey(Date.parse(bill.invoiceDate));
      const first = id !== previousDay;
      if (first) {
        const day = dayTotals?.find((entry) => entry.day === id);
        if (!day) {
          return {
            rows: [],
            error: {
              message: 'Could not load the daily bill total. Try again.',
            },
          };
        }
        rows.push({ type: 'day', id, day });
        previousDay = id;
      }
      const previous = rows[rows.length - 1];
      if (previous?.type === 'bill') previous.last = false;
      rows.push({ type: 'bill', id: bill._id, bill, first, last: true });
    }
  }
  return { rows };
}
