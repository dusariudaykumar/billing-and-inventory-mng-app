import { Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Pencil from 'lucide-react-native/icons/pencil';
import Phone from 'lucide-react-native/icons/phone';
import Plus from 'lucide-react-native/icons/plus';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { api } from '@/data/api';
import { useSession } from '@/data/session';
import type { CustomerDetails, UnpaidInvoices } from '@/data/types';
import { money } from '@/format';
import { displayPhone, openLink, whatsAppUrl } from '@/customers/contact';
import { DueBills, PaidBills } from '@/customers/detail-bills';
import { goBackToCustomers } from '@/customers/navigation';
import { billCount, shortDate } from '@/customers/words';
import { Button, IconButton } from '@/ui/controls';
import { ErrorCard, SkeletonRows, useSnackbar } from '@/ui/feedback';
import { color, motion, ui } from '@/ui/theme';

function reminderText(due: number, bills: number, storeName: string) {
  return `Namaste. ${money(due)} is pending on ${billCount(
    bills
  )} at SRD ${storeName}. Please pay when you can.`;
}

function OwesCard({
  customer,
  dues,
  onOpenFailed,
}: {
  customer: CustomerDetails;
  dues: UnpaidInvoices;
  onOpenFailed: (error: Error) => void;
}) {
  const storeName = useSession()?.store?.name ?? '';
  const { invoiceCount, totalDueAmount } = dues.stats;
  if (!invoiceCount) {
    return (
      <View
        style={{ backgroundColor: color.mint, borderRadius: 22, padding: 18 }}
      >
        <Text style={[ui.label, { color: color.green }]}>Owes nothing</Text>
        <Text style={ui.body}>
          {customer.stats.totalInvoices
            ? 'Every bill is paid.'
            : 'No bills yet.'}
        </Text>
      </View>
    );
  }
  const oldest = dues.invoices[dues.invoices.length - 1].date;
  const message = reminderText(totalDueAmount, invoiceCount, storeName);
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          backgroundColor: color.yellow,
          borderRadius: 22,
          padding: 18,
          gap: 6,
        }}
      >
        <Text style={ui.label}>Owes you</Text>
        <Text
          adjustsFontSizeToFit
          numberOfLines={1}
          style={[ui.title, { fontSize: 44 }]}
        >
          {money(totalDueAmount)}
        </Text>
        <Text style={[ui.body, { color: color.ink }]}>
          on {billCount(invoiceCount)} · oldest from {shortDate(oldest)}
        </Text>
        <Button
          label='Send reminder on WhatsApp'
          icon={MessageCircle}
          disabled={!customer.phone}
          onPress={() =>
            openLink(whatsAppUrl(customer.phone, message), 'WhatsApp').catch(
              onOpenFailed
            )
          }
          style={{ marginTop: 10 }}
        />
      </View>
      <Text style={ui.hint}>Message: “{message}”</Text>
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
    <View style={[ui.row, { gap: 8 }]}>
      {tiles.map((tile) => (
        <View
          key={tile.name}
          style={[ui.card, { flex: 1, padding: 12, gap: 4 }]}
        >
          <Text style={ui.hint}>{tile.name}</Text>
          <Text adjustsFontSizeToFit numberOfLines={1} style={ui.amount}>
            {tile.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

export default function CustomerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const notify = useSnackbar();
  const details = api.useCustomerQuery(id);
  const dues = api.useUnpaidInvoicesQuery(id);
  const [deleteCustomer, deletion] = api.useDeleteCustomerMutation();
  const customer = details.data;
  const error = details.error ?? dues.error;
  const showError = (failure: Error) => notify({ message: failure.message });

  function refresh() {
    details.refetch();
    dues.refetch();
  }

  async function confirmDelete(name: string) {
    const result = await deleteCustomer(id);
    if (result.error) {
      notify({
        message: result.error.message ?? `Could not delete ${name}.`,
        action: { label: 'Retry', onPress: () => confirmDelete(name) },
      });
      return;
    }
    notify({ message: name + ' deleted.' });
    goBackToCustomers();
  }

  function askDelete(details: CustomerDetails) {
    const owes = dues.data?.stats.totalDueAmount ?? 0;
    Alert.alert(
      'Delete ' + details.companyName + '?',
      (owes > 0
        ? `They still owe ${money(owes)}. Their bills stay in Bills. `
        : 'Their bills stay in Bills. ') + 'You cannot undo this.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => confirmDelete(details.companyName),
        },
      ]
    );
  }

  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView
        contentContainerStyle={[ui.content, { paddingBottom: 40 }]}
        refreshControl={
          <RefreshControl
            refreshing={!!customer && (details.isFetching || dues.isFetching)}
            onRefresh={refresh}
          />
        }
      >
        <View style={ui.spread}>
          <IconButton
            label='Back'
            icon={ArrowLeft}
            onPress={goBackToCustomers}
          />
          {customer && (
            <IconButton
              label='Edit customer'
              icon={Pencil}
              onPress={() => router.push(`/customers/${id}/edit`)}
            />
          )}
        </View>
        {error && <ErrorCard error={error} retry={refresh} />}
        {details.isLoading && <SkeletonRows count={4} />}
        {customer && (
          <Animated.View
            entering={FadeIn.duration(motion.fade)}
            style={{ gap: 16 }}
          >
            <View style={{ gap: 4 }}>
              <Text style={ui.title}>{customer.companyName}</Text>
              <Text style={ui.hint}>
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
            <View style={[ui.row, { gap: 8 }]}>
              <Button
                label='New bill'
                icon={Plus}
                variant='secondary'
                style={{ flex: 1.2, minHeight: 46, paddingHorizontal: 10 }}
                onPress={() => router.push(`/bill/new?customerId=${id}`)}
              />
              <Button
                label='Call'
                icon={Phone}
                variant='secondary'
                disabled={!customer.phone}
                style={{ flex: 1, minHeight: 46, paddingHorizontal: 10 }}
                onPress={() =>
                  openLink('tel:' + customer.phone, 'the phone app').catch(
                    showError
                  )
                }
              />
              <Button
                label='WhatsApp'
                icon={MessageCircle}
                variant='secondary'
                disabled={!customer.phone}
                style={{ flex: 1.3, minHeight: 46, paddingHorizontal: 10 }}
                onPress={() =>
                  openLink(whatsAppUrl(customer.phone), 'WhatsApp').catch(
                    showError
                  )
                }
              />
            </View>
            {dues.data ? (
              <OwesCard
                customer={customer}
                dues={dues.data}
                onOpenFailed={showError}
              />
            ) : (
              dues.isLoading && <SkeletonRows count={1} />
            )}
            <Totals stats={customer.stats} />
            {dues.data && <DueBills invoices={dues.data.invoices} />}
            <PaidBills bills={customer.paidSales} />
            <Button
              label='Delete customer'
              icon={Trash2}
              variant='danger'
              busy={deletion.isLoading}
              onPress={() => askDelete(customer)}
              style={{ marginTop: 8 }}
            />
          </Animated.View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
