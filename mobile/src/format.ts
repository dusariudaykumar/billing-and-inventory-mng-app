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

export function startOfDay() {
  return new Date().setHours(0, 0, 0, 0);
}
