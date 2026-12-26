import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useDispatch } from 'react-redux';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import type { Invoice } from '@/data/types';
import { toast } from 'sonner-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { SafeAreaView } from '@/ui/tab-screen';
import { applyPrice, loadStock } from '@/bill/after-save';
import { draftFromInvoice, type BillMode, type Draft } from '@/bill/draft';
import { BillFlow } from '@/bill/flow';

export default function EditBill() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const invoice = api.useInvoiceQuery(id);
  useReloadOnReturn(invoice.refetch);
  const dispatch = useDispatch();
  const [bill, setBill] = useState<{
    draft: Draft;
    mode: BillMode;
    loadedAt: string;
  } | null>(null);

  function load(saved: Invoice) {
    setBill({ ...draftFromInvoice(saved), loadedAt: saved.updatedAt });
  }

  if (invoice.currentData && !bill) load(invoice.currentData);

  if (!bill) {
    return (
      <SafeAreaView className='bg-background flex-1 gap-4 p-5'>
        <Button
          size='icon'
          variant='outline'
          accessibilityLabel='Back'
          onPress={() => router.back()}
        >
          <Icon as={ArrowLeft} size={22} />
        </Button>
        {invoice.error ? (
          <ErrorCard
            error={invoice.error}
            retry={invoice.refetch}
            isRetrying={invoice.isFetching}
          />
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
        toast(reason);
        const fresh = await invoice.refetch();
        if (fresh.data) load(fresh.data);
        else
          toast(
            'Could not load the newer bill. ' +
              (fresh.error?.message ?? 'Close the bill and open it again.')
          );
      }}
      onEdited={async (_saved, changes) => {
        router.back();
        if (changes.length === 0) {
          toast('Bill saved.');
          return;
        }
        const stock = await loadStock(dispatch).catch(
          (error: { message?: string }) => error
        );
        const results = Array.isArray(stock)
          ? await Promise.all(
              changes.map((change) => applyPrice(dispatch, change, stock))
            )
          : [{ error: 'Could not load the stock. ' + stock.message }];
        const failed = results.find((result) => typeof result === 'object');
        toast(
          failed && typeof failed === 'object'
            ? 'Bill saved. ' + failed.error
            : 'Bill saved. New usual prices are set.'
        );
      }}
    />
  );
}
