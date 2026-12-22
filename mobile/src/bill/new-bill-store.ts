import { useSyncExternalStore } from 'react';
import { cache, onSessionChange } from '@/data/session';
import {
  emptyDraft,
  newKey,
  type CreateAttempt,
  type Draft,
  type NewBill,
} from './draft';
import { hasBillContent, keepBill, restoreBill } from './kept-bills';

const newBills = new Map<string, NewBill | null>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  listeners.forEach((listener) => listener());
}

// Kept bills of another user, or of none after Sign out, are gone from the phone; read them again.
onSessionChange(() => {
  newBills.clear();
  notify();
});

function newBill(billKey: string) {
  if (!newBills.has(billKey))
    newBills.set(billKey, restoreBill(cache, billKey, new Date()));
  return newBills.get(billKey) ?? null;
}

function publish(billKey: string, next: NewBill | null) {
  newBills.set(billKey, next);
  keepBill(cache, billKey, next);
  notify();
}

/** `billKey` is keptBillKey(user, store): each user and store has its own new bill. */
export function useNewBill(billKey: string) {
  return useSyncExternalStore(subscribe, () => newBill(billKey));
}

export function hasUnsavedBill(billKey: string) {
  return hasBillContent(newBill(billKey));
}

export function startNewBill(billKey: string) {
  const draft = emptyDraft();
  publish(billKey, {
    id: newKey(),
    draft,
    attempt: null,
    automaticDate: draft.invoiceDate,
  });
}

export function updateNewBill(
  billKey: string,
  update: (draft: Draft) => Draft
) {
  const bill = newBill(billKey);
  if (!bill) throw new Error('There is no new bill for this store.');
  if (bill.attempt)
    throw new Error('This bill is being saved and cannot change now.');
  publish(billKey, { ...bill, draft: update(bill.draft) });
}

export function setCreateAttempt(
  billKey: string,
  attempt: CreateAttempt | null
) {
  const bill = newBill(billKey);
  if (!bill) throw new Error('There is no new bill for this store.');
  publish(billKey, { ...bill, attempt });
}

export function clearNewBill(billKey: string) {
  publish(billKey, null);
}
