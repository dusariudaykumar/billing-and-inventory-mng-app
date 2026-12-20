import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch } from 'react-redux';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import { api } from '@/data/api';
import type { Invoice } from '@/data/types';
import { IconButton } from '@/ui/controls';
import { ErrorCard, SkeletonRows, useSnackbar } from '@/ui/feedback';
import { ui } from '@/ui/theme';
import { applyPrice } from '@/bill/after-save';
import { draftFromInvoice, type BillMode, type Draft } from '@/bill/draft';
import { BillFlow } from '@/bill/flow';

export default function EditBill() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const invoice = api.useInvoiceQuery(id);
  const notify = useSnackbar();
  const dispatch = useDispatch();
  const [bill, setBill] = useState<{
    draft: Draft;
    mode: BillMode;
    loadedAt: string;
  } | null>(null);

  function load(saved: Invoice) {
    setBill({ ...draftFromInvoice(saved), loadedAt: saved.updatedAt });
  }

  useEffect(() => {
    if (invoice.currentData && !bill) load(invoice.currentData);
  }, [invoice.currentData, bill]);

  if (!bill) {
    return (
      <SafeAreaView style={[ui.screen, ui.content]}>
        <IconButton
          label='Back'
          icon={ArrowLeft}
          onPress={() => router.back()}
        />
        {invoice.error ? (
          <ErrorCard error={invoice.error} retry={invoice.refetch} />
        ) : (
          <SkeletonRows count={4} />
        )}
      </SafeAreaView>
    );
  }
  return (
    <BillFlow
      key={bill.loadedAt}
      draft={bill.draft}
      mode={bill.mode}
      update={(change) =>
        setBill(
          (current) => current && { ...current, draft: change(current.draft) }
        )
      }
      initialStep={2}
      onReload={async (reason) => {
        notify({ message: reason });
        const fresh = await invoice.refetch();
        if (fresh.data) load(fresh.data);
        else
          notify({
            message:
              'Could not load the newer bill: ' +
              (fresh.error?.message ?? 'no reply.'),
          });
      }}
      onEdited={async (_saved, changes) => {
        router.back();
        if (changes.length === 0) {
          notify({ message: 'Bill saved.' });
          return;
        }
        const results = await Promise.all(
          changes.map((change) => applyPrice(dispatch, change))
        );
        const failed = results.find((result) => typeof result === 'object');
        notify({
          message:
            failed && typeof failed === 'object'
              ? 'Bill saved. ' + failed.error
              : 'Bill saved. New usual prices are set.',
        });
      }}
    />
  );
}
