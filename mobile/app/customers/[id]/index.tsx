import { HeroAmount } from '@/ui/hero-amount';
import { Fragment, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, { FadeIn } from 'react-native-reanimated';
import { ScopedTheme } from 'uniwind';
import { toast } from 'sonner-native';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Pencil from 'lucide-react-native/icons/pencil';
import Phone from 'lucide-react-native/icons/phone';
import Plus from 'lucide-react-native/icons/plus';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import type { CustomerDetails, UnpaidInvoices } from '@/data/types';
import { money } from '@/format';
import { CustomerSheet } from '@/forms/customer-sheet';
import { ActionRow } from '@/customers/action-row';
import { displayPhone, openLink, whatsAppUrl } from '@/customers/contact';
import { DueBills, PaidBills, takePayment } from '@/customers/detail-bills';
import { DetailsCard } from '@/customers/details-card';
import { goBackToCustomers } from '@/customers/navigation';
import { useSendReminder } from '@/customers/reminder';
import {
  totalsFitBesideLabels,
  totalsFitInColumns,
} from '@/customers/row-layout';
import { billCount, shortDate } from '@/customers/words';
import { ConfirmDialog } from '@/ui/confirm-dialog';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { motion } from '@/ui/motion';
import { SafeAreaView } from '@/ui/tab-screen';
import { useToastAfterSheet } from '@/ui/toaster';
import { WhatsAppChoiceDialog } from '@/whatsapp/choice-dialog';

function showError(failure: Error) {
  toast(failure.message);
}

function OwesCard({
  customer,
  dues,
}: {
  customer: CustomerDetails;
  dues: UnpaidInvoices;
}) {
  const reminder = useSendReminder(customer, dues);
  const { invoiceCount, totalDueAmount } = dues.stats;
  if (!invoiceCount) {
    return (
      <View className='bg-mint gap-1 rounded-[22px] p-[18px]'>
        <Text variant='label' className='text-green'>
          Owes nothing
        </Text>
        <Text>
          {customer.stats.totalInvoices ? 'Every bill is paid.' : 'No bills yet.'}
        </Text>
      </View>
    );
  }
  const oldest = dues.invoices[dues.invoices.length - 1].date;
  return (
    <View className='gap-2'>
      <ScopedTheme theme='light'>
        <View className='bg-yellow gap-1.5 rounded-[22px] p-[18px]'>
          <Text variant='label'>Owes you</Text>
          <HeroAmount amount={totalDueAmount} />
          <Text className='text-foreground'>
            {invoiceCount === 1
              ? 'on 1 bill from ' + shortDate(oldest)
              : 'on ' + billCount(invoiceCount) + ' · oldest from ' + shortDate(oldest)}
          </Text>
          <Button
            className='mt-2.5'
            busy={reminder.busy}
            accessibilityLabel='Send reminder on WhatsApp'
            onPress={() => void reminder.sendReminder()}
          >
            <Icon as={MessageCircle} className='text-primary-foreground' />
            <Text>Send reminder</Text>
          </Button>
          {reminder.error && (
            <Text
              accessibilityLiveRegion='polite'
              className='text-destructive'
            >
              {reminder.error}
            </Text>
          )}
        </View>
      </ScopedTheme>
      <WhatsAppChoiceDialog {...reminder.whatsAppChoice} />
    </View>
  );
}

function Totals({ stats }: { stats: CustomerDetails['stats'] }) {
  const [width, setWidth] = useState(0);
  const tiles = [
    { name: 'Business', value: money(stats.totalBusiness) },
    { name: 'Paid', value: money(stats.totalPaid) },
    { name: 'Bills', value: String(stats.totalInvoices) },
  ];
  const measured = useOneLineWidths(tiles.length * 2);
  const totals = tiles.map((_, index) => ({
    labelWidth: measured.widths[index * 2],
    valueWidth: measured.widths[index * 2 + 1],
  }));
  const isMeasured = width > 0 && measured.isComplete;
  const columns = !isMeasured || totalsFitInColumns(totals, width);
  // When one value cannot sit beside its label, every value goes under its label, so the rows match.
  const stacked = isMeasured && !totalsFitBesideLabels(totals, width);
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {/* Each label and value drawn on one line at the current font size; a font size change redraws them. */}
      <View
        pointerEvents='none'
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
        className='absolute left-0 top-0 w-[2000px] flex-row items-start opacity-0'
      >
        {tiles.map((tile, index) => (
          <Fragment key={tile.name}>
            <Text variant='hint' onLayout={measured.onLayout(index * 2)}>
              {tile.name}
            </Text>
            <Text variant='amount' onLayout={measured.onLayout(index * 2 + 1)}>
              {tile.value}
            </Text>
          </Fragment>
        ))}
      </View>
      {columns ? (
        <View className='flex-row gap-2'>
          {tiles.map((tile) => (
            <Card key={tile.name} className='flex-1 gap-1 p-3'>
              <Text variant='hint'>{tile.name}</Text>
              <Text variant='amount'>{tile.value}</Text>
            </Card>
          ))}
        </View>
      ) : (
        <Card>
          {tiles.map((tile, index) => (
            <View key={tile.name}>
              {index > 0 && <Separator />}
              <View
                className={
                  stacked
                    ? 'gap-0.5 px-4 py-3'
                    : 'flex-row items-center justify-between gap-3 px-4 py-3'
                }
              >
                <Text variant='hint'>{tile.name}</Text>
                <Text variant='amount'>{tile.value}</Text>
              </View>
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}

/** Widths of the texts drawn on one line; onLayout reports each again when its text or the font size changes. */
function useOneLineWidths(count: number) {
  const [widths, setWidths] = useState<number[]>(() => Array(count).fill(0));
  return {
    widths,
    isComplete: widths.every((width) => width > 0),
    onLayout: (index: number) => (event: LayoutChangeEvent) => {
      const width = event.nativeEvent.layout.width;
      setWidths((current) =>
        current[index] === width
          ? current
          : current.map((old, at) => (at === index ? width : old))
      );
    },
  };
}

/** Shown instead of a delete confirm: the server refuses to delete a customer who owes. */
function StillOwesDialog({
  customer,
  dues,
  open,
  onClose,
}: {
  customer: CustomerDetails;
  dues: UnpaidInvoices;
  open: boolean;
  onClose: () => void;
}) {
  const { invoiceCount, totalDueAmount } = dues.stats;
  return (
    <ConfirmDialog
      open={open}
      title='Cannot delete customer'
      body={`This customer still owes ${money(totalDueAmount)} on ${billCount(invoiceCount)}. Take the payment first.`}
      action='Take payment'
      onConfirm={() => {
        onClose();
        takePayment(dues.invoices[0].id);
      }}
      onCancel={onClose}
    />
  );
}

type Asking = 'edit' | 'delete' | 'still-owes' | null;

export default function CustomerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const details = api.useCustomerQuery(id);
  const dues = api.useUnpaidInvoicesQuery(id);
  useReloadOnReturn(() => {
    details.refetch();
    dues.refetch();
  });
  const [deleteCustomer, deletion] = api.useDeleteCustomerMutation();
  const [asking, setAsking] = useState<Asking>(null);
  const [pulled, setPulled] = useState(false);
  const toastAfterSheet = useToastAfterSheet(asking === 'edit');
  const customer = details.data;
  const error = details.error ?? dues.error;

  function refresh() {
    details.refetch();
    dues.refetch();
  }

  function askDelete() {
    const owes = (dues.data?.stats.invoiceCount ?? 0) > 0;
    setAsking(owes ? 'still-owes' : 'delete');
  }

  async function confirmDelete() {
    setAsking(null);
    const result = await deleteCustomer(id);
    if (result.error) {
      toast(result.error.message ?? 'The customer was not deleted. Try again.');
      refresh();
      return;
    }
    toast('Customer deleted.');
    goBackToCustomers();
  }

  return (
    <SafeAreaView className='bg-background flex-1'>
      <ScrollView
        contentContainerClassName='gap-4 px-5 pt-2 pb-10'
        refreshControl={
          <RefreshControl
            refreshing={pulled}
            onRefresh={async () => {
              setPulled(true);
              await Promise.all([details.refetch(), dues.refetch()]);
              setPulled(false);
            }}
          />
        }
      >
        <View className='flex-row items-center justify-between'>
          <Button
            size='icon'
            variant='outline'
            accessibilityLabel='Back'
            onPress={goBackToCustomers}
          >
            <Icon as={ArrowLeft} />
          </Button>
          {customer && (
            <Button
              size='icon'
              variant='outline'
              accessibilityLabel='Edit customer'
              onPress={() => setAsking('edit')}
            >
              <Icon as={Pencil} />
            </Button>
          )}
        </View>
        {error && (
          <ErrorCard
            error={error}
            retry={refresh}
            isRetrying={details.isFetching || dues.isFetching}
          />
        )}
        {details.isLoading && <SkeletonRows count={4} />}
        {customer && (
          <Animated.View
            entering={FadeIn.duration(motion.fade)}
            className='gap-4'
          >
            <View className='gap-1'>
              <Text variant='title'>{customer.companyName}</Text>
              {!!customer.phone && (
                <Text variant='hint'>{displayPhone(customer.phone)}</Text>
              )}
            </View>
            <ActionRow
              actions={[
                {
                  label: 'New bill',
                  icon: Plus,
                  onPress: () => router.push(`/bill/new?customerId=${id}`),
                },
                {
                  label: 'Call',
                  icon: Phone,
                  disabled: !customer.phone,
                  onPress: () =>
                    openLink('tel:' + customer.phone, 'the phone app').catch(
                      showError
                    ),
                },
                {
                  label: 'WhatsApp',
                  icon: MessageCircle,
                  disabled: !customer.phone,
                  onPress: () =>
                    openLink(whatsAppUrl(customer.phone), 'WhatsApp').catch(
                      showError
                    ),
                },
              ]}
            />
            {dues.data ? (
              <OwesCard customer={customer} dues={dues.data} />
            ) : (
              dues.isLoading && <SkeletonRows count={1} />
            )}
            <Totals stats={customer.stats} />
            {dues.data && <DueBills invoices={dues.data.invoices} />}
            <PaidBills
              bills={customer.paidSales}
              paidCount={
                customer.stats.totalInvoices - (dues.data?.stats.invoiceCount ?? 0)
              }
            />
            <DetailsCard customer={customer} />
            <Button
              variant='destructive'
              className='mt-2'
              busy={deletion.isLoading}
              disabled={!dues.data}
              onPress={askDelete}
            >
              <Icon as={Trash2} className='text-destructive' />
              <Text>Delete customer</Text>
            </Button>
          </Animated.View>
        )}
      </ScrollView>
      {customer && asking === 'edit' && (
        <CustomerSheet
          open
          customer={{
            _id: id,
            name: customer.name,
            companyName: customer.companyName,
            contactDetails: {
              phone: customer.phone,
              email: customer.email || null,
              address: customer.address || null,
            },
          }}
          onClose={() => setAsking(null)}
          onSaved={() => toastAfterSheet('Customer saved.')}
        />
      )}
      {customer && dues.data && (
        <StillOwesDialog
          customer={customer}
          dues={dues.data}
          open={asking === 'still-owes'}
          onClose={() => setAsking(null)}
        />
      )}
      <ConfirmDialog
        open={asking === 'delete'}
        title='Delete customer?'
        body='Their bills stay in Bills. You cannot undo this.'
        action='Delete'
        destructive
        testID='confirm-delete-customer'
        onCancel={() => setAsking(null)}
        onConfirm={() => void confirmDelete()}
      />
    </SafeAreaView>
  );
}
