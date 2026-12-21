import { Pressable, View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';
import Search from 'lucide-react-native/icons/search';
import Plus from 'lucide-react-native/icons/plus';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Check from 'lucide-react-native/icons/check';
import { api } from '@/data/api';
import type { Sales } from '@/data/types';
import { money } from '@/format';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { FormField } from '@/ui/form-field';
import { ListRow, Tile } from '@/ui/list';
import {
  customerFromRecord,
  customerTitle,
  total,
  type BillCustomer,
  type Draft,
} from './draft';
import { formatPhone, Initials, useDebounced } from './parts';

export function CustomerStep({
  draft,
  onPick,
  onNewCustomer,
  onShowItems,
}: {
  draft: Draft;
  onPick: (customer: BillCustomer) => void;
  onNewCustomer: () => void;
  onShowItems: () => void;
}) {
  const form = useForm({ defaultValues: { search: '' } });
  const search = useWatch({ control: form.control, name: 'search' });
  const query = useDebounced(search.trim());
  const found = api.useCustomersQuery(
    { page: 1, limit: 20, search: query },
    { skip: !query }
  );
  const recent = api.useSalesQuery(recentBills, { skip: !!query });
  const list = query ? found : recent;
  const rows: BillCustomer[] = query
    ? (found.currentData?.customers ?? []).map(customerFromRecord)
    : lastBilledCustomers(recent.currentData?.sales ?? []);
  const count = draft.lines.length;

  return (
    <View className='gap-3.5'>
      <Pressable
        accessibilityRole='button'
        onPress={onShowItems}
        className='border-border bg-muted flex-row items-center justify-between gap-2 overflow-hidden rounded-[18px] border p-4'
      >
        <Text numberOfLines={1} className='shrink'>
          {count} {count === 1 ? 'line' : 'lines'} on this bill
        </Text>
        <View className='shrink-0 flex-row items-center gap-1.5'>
          <Text variant='amount'>{money(total(draft) / 100)}</Text>
          <Icon as={ChevronRight} size={18} className='text-body' />
        </View>
      </Pressable>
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
      <Card>
        <ListRow
          title='New customer'
          subtitle='Add them and use them on this bill'
          onPress={onNewCustomer}
          leading={
            <Tile className='bg-primary rounded-full'>
              <Icon as={Plus} size={22} className='text-primary-foreground' />
            </Tile>
          }
          trailing={<Icon as={ChevronRight} size={20} className='text-body' />}
        />
      </Card>
      <Text variant='label'>
        {query ? 'Customers matching “' + query + '”' : 'Recent customers'}
      </Text>
      {list.error && <ErrorCard error={list.error} retry={list.refetch} />}
      {list.isFetching && !list.currentData && <SkeletonRows count={4} />}
      {list.currentData && rows.length === 0 && (
        <EmptyState
          message={
            query
              ? `No customer matches “${query}”.`
              : 'No bills yet, so no recent customers. Search, or add a new customer.'
          }
          label='New customer'
          onPress={onNewCustomer}
        />
      )}
      {rows.length > 0 && (
        <Card>
          {rows.map((customer, index) => (
            <View key={customer.id}>
              {index > 0 && <Separator />}
              <CustomerRow
                customer={customer}
                chosen={draft.customer?.id === customer.id}
                onPick={onPick}
              />
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}

const recentBills = { page: 1, limit: 40 };
const recentCount = 5;

// The sales list is newest first, so the first bill of each customer is their last one.
function lastBilledCustomers(sales: Sales['sales']) {
  const seen = new Map<string, BillCustomer>();
  for (const sale of sales) {
    const customer = sale.customerInfo;
    if (!customer || seen.has(customer._id)) continue;
    seen.set(customer._id, customerFromRecord(customer));
    if (seen.size === recentCount) break;
  }
  return Array.from(seen.values());
}

function CustomerRow({
  customer,
  chosen,
  onPick,
}: {
  customer: BillCustomer;
  chosen: boolean;
  onPick: (customer: BillCustomer) => void;
}) {
  const details = api.useCustomerQuery(customer.id);
  const due = details.currentData?.stats.dueAmount;
  const phone = formatPhone(customer.phone);
  const dues =
    due === undefined ? null : due > 0 ? money(due) + ' due' : 'no dues';
  return (
    <ListRow
      title={customerTitle(customer)}
      subtitle={
        details.error ? (
          'dues not loaded: ' + details.error.message
        ) : (
          <Text variant='hint' numberOfLines={1}>
            {phone}
            {phone && dues && ' · '}
            {dues && (
              <Text
                variant='hint'
                className={due ? 'font-label text-orange' : undefined}
              >
                {dues}
              </Text>
            )}
          </Text>
        )
      }
      leading={<Initials name={customerTitle(customer)} />}
      trailing={chosen && <Icon as={Check} size={22} className='text-green' />}
      onPress={() => onPick(customer)}
    />
  );
}
