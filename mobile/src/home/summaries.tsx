import { Fragment } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import type { Dashboard } from '@/data/types';
import { money, toPaise } from '@/format';
import { color, ui } from '@/ui/theme';
import { Divider, ListRow } from '@/ui/list';

export function MonthlySales({
  months,
  date,
}: {
  months: Dashboard['monthlySalesData'];
  date: number;
}) {
  const current = new Date(date).getMonth();
  const month = months[current];
  const previous = months[current - 1];
  const chart = months.slice(Math.max(current - 5, 0), current + 1);
  const peak = Math.max(...chart.map((item) => item.revenue), 1);
  const difference = previous
    ? toPaise(month.revenue) - toPaise(previous.revenue)
    : null;
  const monthName = new Date(date).toLocaleDateString('en-IN', {
    month: 'long',
  });
  return (
    <View style={[ui.card, { padding: 16, gap: 6 }]}>
      <View style={ui.spread}>
        <Text style={ui.label}>Sales in {monthName}</Text>
        <Text style={ui.hint}>
          {month.sales} {month.sales === 1 ? 'bill' : 'bills'}
        </Text>
      </View>
      <Text style={ui.title}>{money(month.revenue)}</Text>
      {difference !== null && (
        <Text
          style={[
            ui.hint,
            { color: difference >= 0 ? color.green : color.orange },
          ]}
        >
          {difference === 0
            ? 'Same as'
            : money(Math.abs(difference) / 100) +
              (difference > 0 ? ' more than' : ' less than')}{' '}
          {previous.month}
        </Text>
      )}
      <View style={[ui.row, { alignItems: 'flex-end', gap: 8, marginTop: 8 }]}>
        {chart.map((point) => (
          <View
            key={point.month}
            accessible
            accessibilityLabel={point.month + ' ' + money(point.revenue)}
            style={{ flex: 1, gap: 6 }}
          >
            <View
              style={{
                height: Math.max(2, (76 * point.revenue) / peak),
                borderRadius: 6,
                backgroundColor: point === month ? color.ink : color.border,
              }}
            />
            <Text style={[ui.hint, { textAlign: 'center' }]}>
              {point.month}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function CollectFrom({
  customers,
}: {
  customers: Dashboard['customersWithDues'];
}) {
  return (
    <>
      <View style={ui.spread}>
        <Text style={ui.label}>Collect from</Text>
        <Text
          style={ui.link}
          onPress={() => router.navigate('/customers?filter=due')}
        >
          All dues
        </Text>
      </View>
      <View style={ui.card}>
        {!customers.length && <ListRow title='No customers with dues.' />}
        {customers.map((customer, index) => (
          <Fragment key={customer.id}>
            {index > 0 && <Divider />}
            <ListRow
              title={customer.companyName || customer.name}
              onPress={() => router.push(`/customers/${customer.id}`)}
              leading={
                <View style={[ui.tile, { borderRadius: 21 }]}>
                  <Text style={ui.label}>
                    {(customer.companyName || customer.name)
                      .split(' ')
                      .map((word) => word[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </Text>
                </View>
              }
              subtitle={
                customer.invoiceCount +
                (customer.invoiceCount === 1 ? ' bill' : ' bills')
              }
              trailing={
                <Text style={[ui.amount, { color: color.orange }]}>
                  {money(customer.dueAmount)}
                </Text>
              }
            />
          </Fragment>
        ))}
      </View>
    </>
  );
}

export function Totals({ data }: { data: Dashboard }) {
  const { stats, revenueStatus } = data;
  const rows = [
    [
      { name: 'Revenue', value: money(stats.totalRevenue) },
      { name: 'Customers', value: stats.totalCustomers },
      { name: 'Items', value: stats.totalItems },
    ],
    revenueStatus.map((status) => ({
      name: status.name === 'Partially Paid' ? 'Partly paid' : status.name,
      value: money(status.value),
    })),
  ];
  return (
    <>
      <Text style={ui.label}>All time</Text>
      <View style={ui.card}>
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 && <Divider />}
            <View style={[ui.row, { padding: 14, gap: 8 }]}>
              {row.map((cell) => (
                <View key={cell.name} style={{ flex: 1, gap: 4 }}>
                  <Text style={ui.hint} adjustsFontSizeToFit numberOfLines={1}>
                    {cell.name}
                  </Text>
                  <Text
                    style={ui.amount}
                    adjustsFontSizeToFit
                    numberOfLines={1}
                  >
                    {cell.value}
                  </Text>
                </View>
              ))}
            </View>
          </Fragment>
        ))}
      </View>
    </>
  );
}
