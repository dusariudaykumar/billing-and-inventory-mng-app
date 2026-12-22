#!/usr/bin/env node
// usage: expected.mjs <base-url>   prints KEY=value lines for the values that depend on today's date (Asia/Kolkata)
const baseUrl = (process.argv[2] ?? '').replace(/\/$/, '');
if (!baseUrl) {
  console.error('usage: expected.mjs <base-url>');
  process.exit(2);
}

let token = '';
async function api(path, init = {}) {
  const response = await fetch(baseUrl + path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    throw new Error(`${path} failed with ${response.status}: ${payload.message ?? 'no message'}`);
  }
  return payload.data;
}

const zone = 'Asia/Kolkata';
const dayOf = (date) => new Date(date).toLocaleDateString('en-CA', { timeZone: zone });
const part = (date, options) => new Date(date).toLocaleDateString('en-GB', { timeZone: zone, ...options });
const rupees = (amount) => '₹' + Math.round(amount).toLocaleString('en-IN');
const billWord = (count) => `${count} ${count === 1 ? 'bill' : 'bills'}`;

function dayLabel(day, today) {
  const yesterday = dayOf(Date.parse(today) - 86400000);
  if (day === today) return 'Today';
  if (day === yesterday) return 'Yesterday';
  return `.*${part(day, { day: 'numeric', month: 'short' })}.*`;
}

token = (await api('/api/auth', { method: 'POST', body: JSON.stringify({ email: 'review@example.test', password: 'Review@12345' }) })).token;
const stores = await api('/api/stores');
const storeId = (code) => stores.find((store) => store.code === code)._id;
const now = Date.now();
const today = dayOf(now);
const lines = { TODAY_LONG: `${part(now, { weekday: 'long' })}, ${part(now, { day: 'numeric', month: 'long' })}` };
lines.TODAY_SHORT = part(now, { day: 'numeric', month: 'short' }).replace(/ /g, '.');

for (const [prefix, code] of [['S1', 'SRD-01'], ['S2', 'SRD-02']]) {
  const sales = await api(`/api/sales?storeId=${storeId(code)}&limit=100&sort=invoiceDate`);
  const todayTotal = sales.dayTotals.find((entry) => entry.day === today);
  lines[`${prefix}_TODAY_BILLS`] = billWord(todayTotal?.billCount ?? 0);
  lines[`${prefix}_TODAY_TOTAL`] = rupees(todayTotal?.totalAmount ?? 0);

  const month = today.slice(0, 7);
  const previousMonth = dayOf(new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 15)).slice(0, 7);
  const inMonth = (key) => sales.sales.filter((bill) => dayOf(bill.invoiceDate).startsWith(key));
  const sum = (bills) => bills.reduce((total, bill) => total + bill.totalAmount, 0);
  const difference = sum(inMonth(month)) - sum(inMonth(previousMonth));
  const previousName = part(`${previousMonth}-15`, { month: 'long' });
  lines[`${prefix}_MONTH_TITLE`] = `Sales in ${part(now, { month: 'long' })}`;
  lines[`${prefix}_MONTH_BILLS`] = billWord(inMonth(month).length);
  lines[`${prefix}_MONTH_TOTAL`] = rupees(sum(inMonth(month)));
  lines[`${prefix}_MONTH_DIFF`] =
    // A pattern: the words after the amount are joined with no-break spaces.
    difference === 0 ? `Same.as.${previousName}` : `${rupees(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'}.than.${previousName}`;

  sales.dayTotals.slice(0, 3).forEach((entry, index) => {
    lines[`${prefix}_DAY${index + 1}_LABEL`] = dayLabel(entry.day, today);
    lines[`${prefix}_DAY${index + 1}_TOTAL`] = rupees(entry.totalAmount);
  });
  // A pattern, not text: the app may join day and month with a no-break space.
  for (const bill of sales.sales) lines[`${prefix}_DATE_${bill.invoiceNumber}`] = part(bill.invoiceDate, { day: 'numeric', month: 'short' }).replace(/ /g, '.');
  const last = sales.sales[0];
  lines[`${prefix}_NEXT_INVOICE`] = String(Number(last.invoiceNumber) + 1).padStart(last.invoiceNumber.length, '0');
}

for (const [key, value] of Object.entries(lines)) console.log(`${key}=${value}`);
