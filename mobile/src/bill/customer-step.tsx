import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Search from 'lucide-react-native/icons/search';
import Plus from 'lucide-react-native/icons/plus';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Check from 'lucide-react-native/icons/check';
import { api } from '@/data/api';
import type { Sales } from '@/data/types';
import { money } from '@/format';
import { Field } from '@/ui/controls';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { Divider, ListRow } from '@/ui/list';
import { color, ui } from '@/ui/theme';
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
  const [search, setSearch] = useState('');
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
    <View style={{ gap: 14 }}>
      <Pressable
        accessibilityRole='button'
        onPress={onShowItems}
        style={[
          ui.spread,
          ui.card,
          { padding: 16, backgroundColor: color.tile },
        ]}
      >
        <Text style={ui.body}>
          {count} {count === 1 ? 'line' : 'lines'} on this bill
        </Text>
        <View style={[ui.row, { gap: 6 }]}>
          <Text style={ui.amount}>{money(total(draft) / 100)}</Text>
          <ChevronRight size={18} color={color.text} />
        </View>
      </Pressable>
      <Field
        label='Find a customer'
        placeholder='Name or phone number'
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        suffix={<Search size={20} color={color.subtle} />}
      />
      <View style={ui.card}>
        <ListRow
          title='New customer'
          subtitle='Add them and use them on this bill'
          onPress={onNewCustomer}
          leading={
            <View
              style={[
                ui.tile,
                { borderRadius: 21, backgroundColor: color.ink },
              ]}
            >
              <Plus size={22} color={color.white} />
            </View>
          }
          trailing={<ChevronRight size={20} color={color.text} />}
        />
      </View>
      <Text style={ui.label}>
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
        <View style={ui.card}>
          {rows.map((customer, index) => (
            <View key={customer.id}>
              {index > 0 && <Divider />}
              <CustomerRow
                customer={customer}
                chosen={draft.customer?.id === customer.id}
                onPick={onPick}
              />
            </View>
          ))}
        </View>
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
  const dues = details.error
    ? 'dues not loaded: ' + details.error.message
    : due === undefined
    ? null
    : due > 0
    ? money(due) + ' due'
    : 'no dues';
  return (
    <ListRow
      title={customerTitle(customer)}
      subtitle={[formatPhone(customer.phone), dues].filter(Boolean).join(' · ')}
      leading={<Initials name={customerTitle(customer)} />}
      trailing={chosen ? <Check size={22} color={color.green} /> : undefined}
      onPress={() => onPick(customer)}
    />
  );
}
