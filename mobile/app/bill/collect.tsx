import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Search from 'lucide-react-native/icons/search';
import { api } from '@/data/api';
import { formatDate, money } from '@/format';
import { Field, IconButton } from '@/ui/controls';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { Divider, ListRow } from '@/ui/list';
import { color, ui } from '@/ui/theme';
import { customerTitle } from '@/bill/draft';
import { formatPhone, Initials, StatusChip, useDebounced } from '@/bill/parts';

type Picked = { id: string; title: string };

function CustomerPicker({ onPick }: { onPick: (customer: Picked) => void }) {
  const [search, setSearch] = useState('');
  const query = useDebounced(search.trim());
  const dashboard = api.useDashboardQuery();
  const found = api.useCustomersQuery(
    { page: 1, limit: 20, search: query },
    { skip: !query }
  );
  const dues = dashboard.currentData?.customersWithDues ?? [];
  return (
    <>
      <Field
        label='Find a customer'
        placeholder='Name or phone number'
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        suffix={<Search size={20} color={color.subtle} />}
      />
      {query ? (
        <>
          <Text style={ui.label}>Customers matching “{query}”</Text>
          {found.error && (
            <ErrorCard error={found.error} retry={found.refetch} />
          )}
          {found.isFetching && !found.currentData && <SkeletonRows />}
          {found.currentData?.customers.length === 0 && (
            <Text style={ui.hint}>No customer matches “{query}”.</Text>
          )}
          {!!found.currentData?.customers.length && (
            <View style={ui.card}>
              {found.currentData.customers.map((customer, index) => (
                <View key={customer._id}>
                  {index > 0 && <Divider />}
                  <ListRow
                    title={customerTitle(customer)}
                    subtitle={formatPhone(customer.contactDetails?.phone ?? '')}
                    leading={<Initials name={customerTitle(customer)} />}
                    trailing={<ChevronRight size={20} color={color.text} />}
                    onPress={() =>
                      onPick({
                        id: customer._id,
                        title: customerTitle(customer),
                      })
                    }
                  />
                </View>
              ))}
            </View>
          )}
        </>
      ) : (
        <>
          <Text style={ui.label}>Owe money</Text>
          {dashboard.error && (
            <ErrorCard error={dashboard.error} retry={dashboard.refetch} />
          )}
          {dashboard.isLoading && <SkeletonRows />}
          {dashboard.currentData && dues.length === 0 && (
            <Text style={ui.hint}>
              No customer owes money right now. Search to find anyone else.
            </Text>
          )}
          {dues.length > 0 && (
            <View style={ui.card}>
              {dues.map((customer, index) => (
                <View key={customer.id}>
                  {index > 0 && <Divider />}
                  <ListRow
                    title={customerTitle(customer)}
                    subtitle={
                      customer.invoiceCount +
                      (customer.invoiceCount === 1 ? ' bill' : ' bills')
                    }
                    leading={<Initials name={customerTitle(customer)} />}
                    trailing={
                      <Text style={[ui.amount, { color: color.orange }]}>
                        {money(customer.dueAmount)}
                      </Text>
                    }
                    onPress={() =>
                      onPick({
                        id: customer.id,
                        title: customerTitle(customer),
                      })
                    }
                  />
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </>
  );
}

function UnpaidBills({ customer }: { customer: Picked }) {
  const bills = api.useUnpaidInvoicesQuery(customer.id);
  const list = bills.currentData?.invoices.filter((bill) => bill.dueAmount > 0);
  return (
    <>
      <View style={ui.spread}>
        <Text style={ui.label}>Unpaid bills</Text>
        {bills.currentData && (
          <Text style={[ui.label, { color: color.orange }]}>
            {money(bills.currentData.stats.totalDueAmount)} due
          </Text>
        )}
      </View>
      {bills.error && <ErrorCard error={bills.error} retry={bills.refetch} />}
      {bills.isFetching && !bills.currentData && <SkeletonRows />}
      {list?.length === 0 && (
        <EmptyState
          message={`${customer.title} has no unpaid bills.`}
          label='Back to Home'
          onPress={() => router.back()}
        />
      )}
      {!!list?.length && (
        <View style={ui.card}>
          {list.map((bill, index) => (
            <View key={bill.id}>
              {index > 0 && <Divider />}
              <ListRow
                title={
                  '#' +
                  bill.invoiceNumber +
                  ' · ' +
                  money(bill.dueAmount) +
                  ' due'
                }
                subtitle={
                  formatDate(bill.date) + ' · total ' + money(bill.totalAmount)
                }
                trailing={<StatusChip status={bill.status} />}
                onPress={() =>
                  router.push({
                    pathname: '/bills/[id]/pay',
                    params: { id: bill.id, from: 'home' },
                  })
                }
              />
            </View>
          ))}
        </View>
      )}
    </>
  );
}

export default function Collect() {
  const [customer, setCustomer] = useState<Picked>();
  useEffect(() => {
    if (!customer) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        setCustomer(undefined);
        return true;
      }
    );
    return () => subscription.remove();
  }, [customer]);
  return (
    <SafeAreaView edges={['top', 'bottom']} style={ui.screen}>
      <View style={[ui.spread, { paddingHorizontal: 20, paddingTop: 8 }]}>
        <IconButton
          label='Back'
          icon={ArrowLeft}
          onPress={() => (customer ? setCustomer(undefined) : router.back())}
        />
        <Text style={[ui.label, { fontSize: 18 }]} numberOfLines={1}>
          {customer ? customer.title : 'Take payment'}
        </Text>
        <View style={{ width: 46 }} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps='handled'
        contentContainerStyle={ui.content}
      >
        {customer ? (
          <UnpaidBills customer={customer} />
        ) : (
          <CustomerPicker onPick={setCustomer} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
