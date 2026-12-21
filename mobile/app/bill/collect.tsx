import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';
import { router } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Search from 'lucide-react-native/icons/search';
import { api } from '@/data/api';
import { formatDate, money } from '@/format';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { FormField } from '@/ui/form-field';
import { ListRow } from '@/ui/list';
import { SafeAreaView } from '@/ui/tab-screen';
import { customerTitle } from '@/bill/draft';
import { formatPhone, Initials, StatusChip, useDebounced } from '@/bill/parts';

type Picked = { id: string; title: string };

function CustomerPicker({ onPick }: { onPick: (customer: Picked) => void }) {
  const form = useForm({ defaultValues: { search: '' } });
  const search = useWatch({ control: form.control, name: 'search' });
  const query = useDebounced(search.trim());
  const dashboard = api.useDashboardQuery();
  const found = api.useCustomersQuery(
    { page: 1, limit: 20, search: query },
    { skip: !query }
  );
  const dues = dashboard.currentData?.customersWithDues ?? [];
  return (
    <>
      <FormField
        control={form.control}
        name='search'
        label='Find a customer'
        placeholder='Name or phone number'
        autoCorrect={false}
        suffix={
          <Icon as={Search} size={20} className='text-muted-foreground' />
        }
      />
      {query ? (
        <>
          <Text variant='label'>Customers matching “{query}”</Text>
          {found.error && (
            <ErrorCard error={found.error} retry={found.refetch} />
          )}
          {found.isFetching && !found.currentData && <SkeletonRows />}
          {found.currentData?.customers.length === 0 && (
            <Text variant='hint'>No customer matches “{query}”.</Text>
          )}
          {!!found.currentData?.customers.length && (
            <Card>
              {found.currentData.customers.map((customer, index) => (
                <View key={customer._id}>
                  {index > 0 && <Separator />}
                  <ListRow
                    title={customerTitle(customer)}
                    subtitle={formatPhone(customer.contactDetails?.phone ?? '')}
                    leading={<Initials name={customerTitle(customer)} />}
                    trailing={
                      <Icon as={ChevronRight} size={20} className='text-body' />
                    }
                    onPress={() =>
                      onPick({
                        id: customer._id,
                        title: customerTitle(customer),
                      })
                    }
                  />
                </View>
              ))}
            </Card>
          )}
        </>
      ) : (
        <>
          <Text variant='label'>Owe money</Text>
          {dashboard.error && (
            <ErrorCard error={dashboard.error} retry={dashboard.refetch} />
          )}
          {dashboard.isLoading && <SkeletonRows />}
          {dashboard.currentData && dues.length === 0 && (
            <Text variant='hint'>
              No customer owes money right now. Search to find anyone else.
            </Text>
          )}
          {dues.length > 0 && (
            <Card>
              {dues.map((customer, index) => (
                <View key={customer.id}>
                  {index > 0 && <Separator />}
                  <ListRow
                    title={customerTitle(customer)}
                    subtitle={
                      customer.invoiceCount +
                      (customer.invoiceCount === 1 ? ' bill' : ' bills')
                    }
                    leading={<Initials name={customerTitle(customer)} />}
                    trailing={
                      <Text variant='amount' className='text-orange'>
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
            </Card>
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
      <View className='flex-row items-center justify-between gap-2'>
        <Text variant='label'>Unpaid bills</Text>
        {bills.currentData && (
          <Text variant='label' className='text-orange'>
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
        <Card>
          {list.map((bill, index) => (
            <View key={bill.id}>
              {index > 0 && <Separator />}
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
        </Card>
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
    <SafeAreaView edges={['top', 'bottom']} className='bg-background flex-1'>
      <View className='flex-row items-center justify-between gap-2 px-5 pt-2'>
        <Button
          size='icon'
          variant='outline'
          accessibilityLabel='Back'
          onPress={() => (customer ? setCustomer(undefined) : router.back())}
        >
          <Icon as={ArrowLeft} size={22} />
        </Button>
        <Text variant='label' className='shrink text-lg' numberOfLines={1}>
          {customer ? customer.title : 'Take payment'}
        </Text>
        <View className='w-[46px]' />
      </View>
      <ScrollView
        keyboardShouldPersistTaps='handled'
        contentContainerClassName='gap-4 p-5'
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
