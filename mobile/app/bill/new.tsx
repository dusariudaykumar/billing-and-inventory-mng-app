import { useEffect, useRef } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useDispatch } from 'react-redux';
import { api } from '@/data/api';
import { toPaise } from '@/format';
import { useSession } from '@/data/session';
import { useSnackbar } from '@/ui/feedback';
import { runAfterSave } from '@/bill/after-save';
import {
  clearNewBill,
  customerFromDetails,
  hasUnsavedBill,
  startNewBill,
  total,
  updateNewBill,
  useNewBill,
  type Draft,
} from '@/bill/draft';
import { BillFlow } from '@/bill/flow';

export default function NewBill() {
  const storeId = useSession()!.store!._id;
  const { customerId } = useLocalSearchParams<{ customerId?: string }>();
  const bill = useNewBill(storeId);
  const notify = useSnackbar();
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
    notify({
      message: 'Your unsaved bill is still here.',
      action: { label: 'Start over', onPress: () => startNewBill(storeId) },
    });
  }, [bill, notify, storeId]);

  useEffect(() => {
    const details = preset.currentData;
    if (details) {
      updateNewBill(storeId, (draft) => ({
        ...draft,
        customer: customerFromDetails(details),
      }));
    }
  }, [preset.currentData, storeId]);

  useEffect(() => {
    if (preset.error)
      notify({
        message: 'Could not load that customer: ' + preset.error.message,
      });
  }, [preset.error, notify]);

  if (!bill) return null;
  return (
    <BillFlow
      key={bill.clientRequestId}
      draft={bill.draft}
      mode={{ kind: 'new', clientRequestId: bill.clientRequestId }}
      update={(change: (draft: Draft) => Draft) =>
        updateNewBill(storeId, change)
      }
      initialStep={0}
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
        // A retry after a lost reply returns the bill saved by the first try, without later edits.
        if (
          toPaise(invoice.totalAmount) !== total(bill.draft) ||
          invoice.items.length !== bill.draft.lines.length
        ) {
          notify({
            message:
              'This bill was saved before the connection dropped, so it does not have your later changes. Edit the bill to add them.',
          });
        }
        clearNewBill();
        router.replace({
          pathname: '/bill/saved',
          params: { id: invoice._id },
        });
      }}
    />
  );
}
