import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Search from 'lucide-react-native/icons/search';
import Plus from 'lucide-react-native/icons/plus';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Check from 'lucide-react-native/icons/check';
import { api } from '@/data/api';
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
  const customers = api.useCustomersQuery({
    page: 1,
    limit: 20,
    ...(query ? { search: query } : {}),
  });
  const dashboard = api.useDashboardQuery();
  const dues = new Map(
    dashboard.currentData?.customersWithDues.map((customer) => [
      customer.id,
      customer.dueAmount,
    ])
  );
  const withDues = query ? [] : dashboard.currentData?.customersWithDues ?? [];
  const rows: (BillCustomer & { due?: number })[] = [
    ...withDues.map((customer) => ({
      id: customer.id,
      name: customer.name,
      companyName: customer.companyName,
      phone: customer.contactInfo.phone ?? '',
      due: customer.dueAmount,
    })),
    ...(customers.currentData?.customers ?? [])
      .filter((customer) => !withDues.some((due) => due.id === customer._id))
      .map((customer) => ({
        ...customerFromRecord(customer),
        due: dues.get(customer._id),
      })),
  ];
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
        placeholder='Customer or business name'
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
        {query ? 'Customers matching “' + query + '”' : 'Customers'}
      </Text>
      {customers.error && (
        <ErrorCard error={customers.error} retry={customers.refetch} />
      )}
      {customers.isFetching && !customers.currentData && (
        <SkeletonRows count={4} />
      )}
      {customers.currentData && rows.length === 0 && (
        <EmptyState
          message={
            query ? `No customer matches “${query}”.` : 'No customers yet.'
          }
          label='New customer'
          onPress={onNewCustomer}
        />
      )}
      {rows.length > 0 && (
        <View style={ui.card}>
          {rows.map((customer, index) => {
            const chosen = draft.customer?.id === customer.id;
            return (
              <View key={customer.id}>
                {index > 0 && <Divider />}
                <ListRow
                  title={customerTitle(customer)}
                  subtitle={
                    formatPhone(customer.phone) +
                    (customer.due ? ' · ' + money(customer.due) + ' due' : '')
                  }
                  leading={<Initials name={customerTitle(customer)} />}
                  trailing={
                    chosen ? <Check size={22} color={color.green} /> : undefined
                  }
                  onPress={() =>
                    onPick({
                      id: customer.id,
                      name: customer.name,
                      companyName: customer.companyName,
                      phone: customer.phone,
                    })
                  }
                />
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
