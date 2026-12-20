import { formatDate } from '@/format';

const dayAndMonth = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
});

/** "19 Dec" this year, "19 Dec 2025" for older dates. */
export function shortDate(value: string) {
  const date = new Date(value);
  return date.getFullYear() === new Date().getFullYear()
    ? dayAndMonth.format(date)
    : formatDate(date);
}

export function lastBillText(value: string) {
  return new Date(value).toDateString() === new Date().toDateString()
    ? 'last today'
    : 'last on ' + shortDate(value);
}

export function billCount(count: number) {
  return count + (count === 1 ? ' bill' : ' bills');
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}
