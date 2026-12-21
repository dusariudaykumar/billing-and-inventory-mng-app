import { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, { FadeIn } from 'react-native-reanimated';
import { toast } from 'sonner-native';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Pencil from 'lucide-react-native/icons/pencil';
import Phone from 'lucide-react-native/icons/phone';
import Plus from 'lucide-react-native/icons/plus';
import Trash2 from 'lucide-react-native/icons/trash-2';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import { useSession } from '@/data/session';
import type { CustomerDetails, UnpaidInvoices } from '@/data/types';
import { money } from '@/format';
import { CustomerSheet } from '@/forms/customer-sheet';
import { displayPhone, openLink, whatsAppUrl } from '@/customers/contact';
import { DueBills, PaidBills, takePayment } from '@/customers/detail-bills';
import { goBackToCustomers } from '@/customers/navigation';
import { billCount, shortDate } from '@/customers/words';
import { ConfirmDelete } from '@/ui/confirm-delete';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { motion } from '@/ui/motion';
import { SafeAreaView } from '@/ui/tab-screen';
import { overHeader, useToastAfterSheet } from '@/ui/toaster';

function reminderText(due: number, bills: number, storeName: string) {
  return `Namaste. ${money(due)} is pending on ${billCount(
    bills
  )} at SRD ${storeName}. Please pay when you can.`;
}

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
  const storeName = useSession()?.store?.name ?? '';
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
  const message = reminderText(totalDueAmount, invoiceCount, storeName);
  return (
    <View className='gap-2'>
      <View className='bg-yellow gap-1.5 rounded-[22px] p-[18px]'>
        <Text variant='label'>Owes you</Text>
        <Text
          variant='title'
          adjustsFontSizeToFit
          numberOfLines={1}
          className='text-[44px] leading-[56px]'
        >
          {money(totalDueAmount)}
        </Text>
        <Text className='text-foreground'>
          on {billCount(invoiceCount)} · oldest from {shortDate(oldest)}
        </Text>
        <Button
          className='mt-2.5'
          disabled={!customer.phone}
          onPress={() =>
            openLink(whatsAppUrl(customer.phone, message), 'WhatsApp').catch(
              showError
            )
          }
        >
          <Icon as={MessageCircle} className='text-primary-foreground' />
          <Text>Send reminder on WhatsApp</Text>
        </Button>
      </View>
      <Text variant='hint'>Message: “{message}”</Text>
    </View>
  );
}

function Totals({ stats }: { stats: CustomerDetails['stats'] }) {
  const tiles = [
    { name: 'Business', value: money(stats.totalBusiness) },
    { name: 'Paid', value: money(stats.totalPaid) },
    { name: 'Bills', value: String(stats.totalInvoices) },
  ];
  return (
    <View className='flex-row gap-2'>
      {tiles.map((tile) => (
        <Card key={tile.name} className='flex-1 gap-1 p-3'>
          <Text variant='hint' adjustsFontSizeToFit numberOfLines={1}>
            {tile.name}
          </Text>
          <Text variant='amount' adjustsFontSizeToFit numberOfLines={1}>
            {tile.value}
          </Text>
        </Card>
      ))}
    </View>
  );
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
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <AlertDialogContent className='bg-card mx-5 rounded-[28px]'>
        <AlertDialogHeader>
          <AlertDialogTitle className='font-display text-[21px]'>
            {`${customer.companyName} still owes ${money(totalDueAmount)}`}
          </AlertDialogTitle>
          <AlertDialogDescription className='text-body text-base'>
            Clear the dues on their {billCount(invoiceCount)} before you delete
            this customer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onPress={onClose}>
            <Text>Keep customer</Text>
          </AlertDialogCancel>
          <AlertDialogAction
            onPress={() => {
              onClose();
              takePayment(dues.invoices[0].id);
            }}
          >
            <Text>Take payment</Text>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type Asking = 'edit' | 'delete' | 'still-owes' | null;

export default function CustomerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const details = api.useCustomerQuery(id);
  const dues = api.useUnpaidInvoicesQuery(id);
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
    toast('Customer deleted.', overHeader);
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
        {error && <ErrorCard error={error} retry={refresh} />}
        {details.isLoading && <SkeletonRows count={4} />}
        {customer && (
          <Animated.View
            entering={FadeIn.duration(motion.fade)}
            className='gap-4'
          >
            <View className='gap-1'>
              <Text variant='title'>{customer.companyName}</Text>
              <Text variant='hint'>
                {[
                  customer.name,
                  customer.phone && displayPhone(customer.phone),
                  customer.address,
                  'since ' + customer.customerSince,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <View className='flex-row gap-2'>
              <Button
                variant='secondary'
                size='sm'
                className='flex-[1.2] px-2.5'
                onPress={() => router.push(`/bill/new?customerId=${id}`)}
              >
                <Icon as={Plus} />
                <Text numberOfLines={1} adjustsFontSizeToFit>
                  New bill
                </Text>
              </Button>
              <Button
                variant='secondary'
                size='sm'
                className='flex-1 px-2.5'
                disabled={!customer.phone}
                onPress={() =>
                  openLink('tel:' + customer.phone, 'the phone app').catch(
                    showError
                  )
                }
              >
                <Icon as={Phone} />
                <Text numberOfLines={1} adjustsFontSizeToFit>
                  Call
                </Text>
              </Button>
              <Button
                variant='secondary'
                size='sm'
                className='flex-[1.3] px-2.5'
                disabled={!customer.phone}
                onPress={() =>
                  openLink(whatsAppUrl(customer.phone), 'WhatsApp').catch(
                    showError
                  )
                }
              >
                <Icon as={MessageCircle} />
                <Text numberOfLines={1} adjustsFontSizeToFit>
                  WhatsApp
                </Text>
              </Button>
            </View>
            {dues.data ? (
              <OwesCard customer={customer} dues={dues.data} />
            ) : (
              dues.isLoading && <SkeletonRows count={1} />
            )}
            <Totals stats={customer.stats} />
            {dues.data && <DueBills invoices={dues.data.invoices} />}
            <PaidBills bills={customer.paidSales} />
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
      <ConfirmDelete
        open={asking === 'delete'}
        thing='customer'
        title={'Delete ' + (customer?.companyName ?? '') + '?'}
        description='Their bills stay in Bills. You cannot undo this.'
        onCancel={() => setAsking(null)}
        onConfirm={() => void confirmDelete()}
      />
    </SafeAreaView>
  );
}
