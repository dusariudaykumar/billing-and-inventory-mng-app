import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addShopDays, daysInMonth, moveToShopDay, shopDay, weekdayOf } from '../bill/shop-date.ts';

test('a bill made at 20:00 GMT on 21 Dec is dated 22 Dec in India', () => {
  assert.deepEqual(shopDay(new Date('2026-12-21T20:00:00Z')), { year: 2026, month: 11, day: 22 });
});

test('picking 31 Dec keeps the bill on 31 Dec in India, whatever the phone zone', () => {
  const now = new Date('2027-01-05T10:00:00Z');
  const moved = moveToShopDay('2026-12-21T20:00:00Z', { year: 2026, month: 11, day: 31 }, now);
  assert.deepEqual(shopDay(new Date(moved)), { year: 2026, month: 11, day: 31 });
});

test('picking today uses the current moment, so the bill is never dated later than now', () => {
  const now = new Date('2026-12-21T20:00:00Z');
  assert.equal(moveToShopDay('2026-12-01T05:00:00Z', shopDay(now), now), now.toISOString());
});

test('yesterday of 1 Jan is 31 Dec of the year before', () => {
  assert.deepEqual(addShopDays({ year: 2027, month: 0, day: 1 }, -1), { year: 2026, month: 11, day: 31 });
});

test('month lengths and weekdays follow the calendar', () => {
  assert.equal(daysInMonth(2028, 1), 29);
  assert.equal(weekdayOf({ year: 2026, month: 11, day: 21 }), 1);
});
