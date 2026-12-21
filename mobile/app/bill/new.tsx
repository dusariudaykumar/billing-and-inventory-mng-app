import { useEffect, useRef } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useDispatch } from 'react-redux';
import { api } from '@/data/api';
import { useSession } from '@/data/session';
import { toast } from 'sonner-native';
import { runAfterSave } from '@/bill/after-save';
import {
  clearNewBill,
  customerFromDetails,
  hasUnsavedBill,
  setCreateAttempt,
  startNewBill,
  updateNewBill,
  useNewBill,
  type Draft,
} from '@/bill/draft';
import { BillFlow } from '@/bill/flow';

export default function NewBill() {
  const storeId = useSession()!.store!._id;
  const { customerId } = useLocalSearchParams<{ customerId?: string }>();
  const bill = useNewBill(storeId);
  const dispatch = useDispatch();
  const preset = api.useCustomerQuery(customerId ?? '', { skip: !customerId });
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (!hasUnsavedBill(storeId)) {
      if (!bill) startNewBill(storeId);
      return;
    }
    toast('Your unsaved bill is still here.', {
      action: { label: 'Start over', onClick: () => startNewBill(storeId) },
    });
  }, [bill, storeId]);

  // The customer from the link is set once: after Generate the bill is gone, and after a failed one the choice stays.
  const presetDone = useRef(false);
  const canPreset = bill !== null && bill.attempt === null;
  useEffect(() => {
    const details = preset.currentData;
    if (!details || !canPreset || presetDone.current) return;
    presetDone.current = true;
    updateNewBill(storeId, (draft) => ({
      ...draft,
      customer: customerFromDetails(details),
    }));
  }, [preset.currentData, canPreset, storeId]);

  useEffect(() => {
    if (preset.error)
      toast('Could not load that customer. ' + preset.error.message);
  }, [preset.error]);

  if (!bill) return null;
  return (
    <BillFlow
      key={bill.id}
      draft={bill.draft}
      mode={{ kind: 'new' }}
      update={(change: (draft: Draft) => Draft) =>
        updateNewBill(storeId, change)
      }
      initialStep={bill.attempt ? 2 : 0}
      attempt={bill.attempt}
      setAttempt={(attempt) => setCreateAttempt(storeId, attempt)}
      onCreated={(invoice, changes) => {
        const savedItems = new Set(
          invoice.items.map((item) => String(item.itemId))
        );
        void runAfterSave(
          dispatch,
          invoice._id,
          invoice.items,
          changes.filter((change) => savedItems.has(change.itemId))
        );
        clearNewBill(storeId);
        router.replace({
          pathname: '/bill/saved',
          params: { id: invoice._id, number: invoice.invoiceNumber },
        });
      }}
    />
  );
}
