import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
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
import type { ScrollIntoView } from './items-step';
import {
  formatPhone,
  Initials,
  useDebounced,
  useLatest,
  WrapPair,
} from './parts';

export function CustomerStep({
  draft,
  onPick,
  onNewCustomer,
  onShowItems,
  scrollToTop,
  scrollIntoView,
}: {
  draft: Draft;
  onPick: (customer: BillCustomer) => void;
  onNewCustomer: () => void;
  onShowItems: () => void;
  scrollToTop: () => void;
  scrollIntoView: ScrollIntoView;
}) {
  // While typing, the bill summary steps aside so the matches sit right under the search box.
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const hide = Keyboard.addListener('keyboardDidHide', () =>
      setSearching(false)
    );
    return () => hide.remove();
  }, []);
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
  const searchBox = useRef<React.ComponentRef<typeof View>>(null);
  const firstMatch = useRef<React.ComponentRef<typeof View>>(null);
  const firstMatchId = query ? rows[0]?.id : undefined;
  const latestScroll = useLatest(scrollIntoView);
  useEffect(() => {
    if (!firstMatchId) return;
    const timer = setTimeout(() => {
      if (firstMatch.current && searchBox.current) {
        latestScroll.current(firstMatch.current, searchBox.current);
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [firstMatchId, latestScroll]);
  const newCustomer = (
    <Card key='new'>
      <ListRow
        title='New customer'
        subtitle={
          <Text variant='hint'>Add them and use them on this bill</Text>
        }
        onPress={onNewCustomer}
        leading={
          <Tile className='bg-primary rounded-full'>
            <Icon as={Plus} size={22} className='text-primary-foreground' />
          </Tile>
        }
        trailing={<Icon as={ChevronRight} size={20} className='text-body' />}
      />
    </Card>
  );

  return (
    <View className='gap-3.5 px-5'>
      {!searching && (
        <Pressable
          accessibilityRole='button'
          onPress={onShowItems}
          className='border-border bg-muted flex-row items-center gap-2 rounded-[18px] border p-4'
        >
          <View className='flex-1 flex-row flex-wrap items-center justify-between gap-x-2'>
            <Text>
              {count} {count === 1 ? 'line' : 'lines'} on this bill
            </Text>
            <Text variant='amount'>{money(total(draft) / 100)}</Text>
          </View>
          <Icon as={ChevronRight} size={18} className='text-body' />
        </Pressable>
      )}
      <View ref={searchBox} collapsable={false}>
        <FormField
          control={form.control}
          name='search'
          label='Find a customer'
          placeholder='Name or phone number'
          autoCorrect={false}
          onFocus={() => {
            setSearching(true);
            scrollToTop();
          }}
          suffix={
            <Icon as={Search} size={20} className='text-muted-foreground' />
          }
        />
      </View>
      {!query && newCustomer}
      {/* The search box already shows the words; dropping the heading lifts the first match above the keyboard. */}
      {!(query && searching) && (
        <Text variant='label'>
          {query ? 'Customers matching “' + query + '”' : 'Recent customers'}
        </Text>
      )}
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
            <View
              key={customer.id}
              ref={index === 0 ? firstMatch : undefined}
              collapsable={false}
            >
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
      {!!query && newCustomer}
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
    due === undefined ? null : due > 0 ? money(due) + '\u00a0due' : 'no dues';
  const duesText = dues && (
    <Text variant='hint' className={due ? 'font-label text-orange' : undefined}>
      {dues}
    </Text>
  );
  return (
    <ListRow
      title={customerTitle(customer)}
      subtitle={
        details.error ? (
          'dues not loaded: ' + details.error.message
        ) : phone && duesText ? (
          <WrapPair
            key={phone + dues}
            hint
            first={<Text variant='hint'>{phone}</Text>}
            second={duesText}
          />
        ) : (
          (duesText ?? <Text variant='hint'>{phone}</Text>)
        )
      }
      leading={<Initials name={customerTitle(customer)} />}
      trailing={chosen && <Icon as={Check} size={22} className='text-green' />}
      onPress={() => onPick(customer)}
    />
  );
}
