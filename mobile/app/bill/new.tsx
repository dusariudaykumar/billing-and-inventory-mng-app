import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useDispatch } from 'react-redux';
import { api } from '@/data/api';
import { useSession } from '@/data/session';
import { toast } from 'sonner-native';
import { saveUsualPrices } from '@/bill/after-save';
import { customerFromDetails, type Draft } from '@/bill/draft';
import { BillFlow } from '@/bill/flow';
import { keptBillKey } from '@/bill/kept-bills';
import {
  clearNewBill,
  hasUnsavedBill,
  setCreateAttempt,
  startNewBill,
  updateNewBill,
  useNewBill,
} from '@/bill/new-bill-store';

export default function NewBill() {
  const session = useSession()!;
  const billKey = keptBillKey(session.user._id, session.store!._id);
  const { customerId } = useLocalSearchParams<{ customerId?: string }>();
  const bill = useNewBill(billKey);
  const dispatch = useDispatch();
  const preset = api.useCustomerQuery(customerId ?? '', { skip: !customerId });
  const [restored, setRestored] = useState(() => hasUnsavedBill(billKey));

  useEffect(() => {
    if (!restored && !bill) startNewBill(billKey);
  }, [restored, bill, billKey]);

  // The customer from the link is set once: after Generate the bill is gone, and after a failed one the choice stays.
  const presetDone = useRef(false);
  const canPreset = bill !== null && bill.attempt === null;
  useEffect(() => {
    const details = preset.currentData;
    if (!details || !canPreset || presetDone.current) return;
    presetDone.current = true;
    updateNewBill(billKey, (draft) => ({
      ...draft,
      customer: customerFromDetails(details),
    }));
  }, [preset.currentData, canPreset, billKey]);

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
        updateNewBill(billKey, change)
      }
      initialStep={bill.attempt ? 2 : 0}
      restored={restored}
      onStartOver={() => {
        setRestored(false);
        startNewBill(billKey);
      }}
      attempt={bill.attempt}
      setAttempt={(attempt) => setCreateAttempt(billKey, attempt)}
      onCreated={(invoice, changes) => {
        const savedItems = new Set(
          invoice.items.map((item) => String(item.itemId))
        );
        void saveUsualPrices(
          dispatch,
          invoice,
          changes.filter((change) => savedItems.has(change.itemId))
        );
        clearNewBill(billKey);
        router.replace({
          pathname: '/bill/saved',
          params: { id: invoice._id, number: invoice.invoiceNumber },
        });
      }}
    />
  );
}
