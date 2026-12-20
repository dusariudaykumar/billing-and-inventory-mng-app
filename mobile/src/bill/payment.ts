import { newKey } from './draft';

// One key per payment attempt on a bill, kept until the server confirms it, so a retry after a lost reply is applied once.
const pending = new Map<string, string>();

export function paymentKey(invoiceId: string) {
  let key = pending.get(invoiceId);
  if (!key) {
    key = newKey();
    pending.set(invoiceId, key);
  }
  return key;
}

export function paymentSaved(invoiceId: string) {
  pending.delete(invoiceId);
}
