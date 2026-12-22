// The New bill draft kept on the phone, so a bill survives Android closing the app.
// Relative imports only: the unit tests run this file directly in Node.
import type { NewBill } from './draft';
import { sameShopDay, shopDay } from './shop-date.ts';

export type KeyValueStore = {
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
  removeItemSync(key: string): unknown;
  getAllKeysSync(): string[];
};

const keptBillPrefix = 'new-bill:';

export function keptBillKey(userId: string, storeId: string) {
  return `${keptBillPrefix}${userId}:${storeId}`;
}

export function hasBillContent(bill: NewBill | null) {
  return (
    !!bill &&
    (bill.attempt !== null ||
      bill.draft.lines.length > 0 ||
      bill.draft.customer !== null)
  );
}

/** Writes the bill, or removes it once nothing is left to lose (saved, started over, or empty). */
export function keepBill(store: KeyValueStore, key: string, bill: NewBill | null) {
  if (hasBillContent(bill)) store.setItemSync(key, JSON.stringify(bill));
  else store.removeItemSync(key);
}

/** The kept bill, dated today unless the worker set its date or a send of it is not confirmed. */
export function restoreBill(
  store: KeyValueStore,
  key: string,
  now: Date,
): NewBill | null {
  const kept = store.getItemSync(key);
  if (!kept) return null;
  const bill: NewBill = JSON.parse(kept);
  const { invoiceDate } = bill.draft;
  const dateIsAutomatic = invoiceDate === bill.automaticDate;
  if (
    bill.attempt === null &&
    dateIsAutomatic &&
    !sameShopDay(shopDay(new Date(invoiceDate)), shopDay(now))
  ) {
    const today = now.toISOString();
    return { ...bill, automaticDate: today, draft: { ...bill.draft, invoiceDate: today } };
  }
  return bill;
}

/** Keys to remove when the session changes: every cached list, and kept bills unless their user stays signed in. */
export function keysToForget(keys: string[], stayingUserId: string | null) {
  const staysKept = stayingUserId && keptBillPrefix + stayingUserId + ':';
  return keys.filter((key) => !staysKept || !key.startsWith(staysKept));
}
