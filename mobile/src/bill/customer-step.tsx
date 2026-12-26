import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';
import Search from 'lucide-react-native/icons/search';
import Plus from 'lucide-react-native/icons/plus';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Check from 'lucide-react-native/icons/check';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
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
  billTotal,
  customerTitle,
  type BillCustomer,
  type BillMode,
  type Draft,
} from './draft';
import {
  formatPhone,
  Initials,
  useDebounced,
  useLatest,
  WrapPair,
  type Measurable,
} from './parts';

export function CustomerStep({
  draft,
  mode,
  onPick,
  onNewCustomer,
  onShowItems,
  scrollToTop,
  scrollIntoView,
  deletedCustomerNotice,
}: {
  draft: Draft;
  mode: BillMode;
  /** Set when the bill's customer was deleted: the worker picks another one here. */
  deletedCustomerNotice?: string;
  onPick: (customer: BillCustomer) => void;
  onNewCustomer: () => void;
  onShowItems: () => void;
  scrollToTop: () => void;
  scrollIntoView: (target: Measurable, keepInView: Measurable) => void;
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
  const list = api.useBillCustomersQuery(query);
  useReloadOnReturn(list.refetch);
  const rows = list.currentData?.customers ?? [];
  const services = draft.lines.filter((line) => line.kind === 'service').length;
  const items = draft.lines.length - services;
  const summary = [
    (items || !services) && (items === 1 ? '1 item' : items + ' items'),
    services && (services === 1 ? '1 service' : services + ' services'),
  ]
    .filter(Boolean)
    .join(' and ');
  const searchBox = useRef<React.ComponentRef<typeof View>>(null);
  const firstMatch = useRef<React.ComponentRef<typeof View>>(null);
  const firstMatchId = query ? rows[0]?._id : undefined;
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
      {deletedCustomerNotice && (
        <View className='bg-rose flex-row items-start gap-2 rounded-2xl p-3.5'>
          <Icon as={TriangleAlert} size={18} className='text-red mt-0.5' />
          <Text accessibilityLiveRegion='polite' className='text-red flex-1'>
            {deletedCustomerNotice}
          </Text>
        </View>
      )}
      {!searching && (
        <Pressable
          accessibilityRole='button'
          onPress={onShowItems}
          className='border-border bg-muted flex-row items-center gap-2 rounded-[18px] border p-4'
        >
          <View className='flex-1 flex-row flex-wrap items-center justify-between gap-x-2'>
            <Text>{summary} on this bill</Text>
            <Text variant='amount'>{money(billTotal(draft, mode) / 100)}</Text>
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
      {list.error && (
        <ErrorCard
          error={list.error}
          retry={list.refetch}
          isRetrying={list.isFetching}
        />
      )}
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
          {rows.map((record, index) => (
            <View
              key={record._id}
              ref={index === 0 ? firstMatch : undefined}
              collapsable={false}
            >
              {index > 0 && <Separator />}
              <CustomerRow
                customer={customerFromRecord(record)}
                due={record.dueAmount}
                chosen={draft.customer?.id === record._id}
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

function CustomerRow({
  customer,
  due,
  chosen,
  onPick,
}: {
  customer: BillCustomer;
  due: number;
  chosen: boolean;
  onPick: (customer: BillCustomer) => void;
}) {
  const phone = formatPhone(customer.phone);
  const dues = due > 0 ? money(due) + ' due' : 'no dues';
  const duesText = (
    <Text variant='hint' className={due ? 'font-label text-orange' : undefined}>
      {dues}
    </Text>
  );
  return (
    <ListRow
      title={customerTitle(customer)}
      subtitle={
        phone ? (
          <WrapPair
            key={phone + dues}
            hint
            first={<Text variant='hint'>{phone}</Text>}
            second={duesText}
          />
        ) : (
          duesText
        )
      }
      leading={<Initials name={customerTitle(customer)} />}
      trailing={chosen && <Icon as={Check} size={22} className='text-green' />}
      onPress={() => onPick(customer)}
    />
  );
}
