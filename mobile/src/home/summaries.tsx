import { Fragment } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import type { Dashboard } from '@/data/types';
import { money, toPaise, statusLabel } from '@/format';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { ListRow, Tile } from '@/ui/list';

function fullMonth(date: number, month: number) {
  const day = new Date(date);
  return new Date(day.getFullYear(), month, 1).toLocaleDateString('en-IN', {
    month: 'long',
  });
}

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
  const monthName = fullMonth(date, current);
  const previousName = fullMonth(date, current - 1);
  return (
    <Card className='gap-1.5 p-4'>
      <View className='flex-row items-center justify-between gap-2'>
        <Text variant='label'>Sales in {monthName}</Text>
        <Text variant='hint'>
          {month.sales} {month.sales === 1 ? 'bill' : 'bills'}
        </Text>
      </View>
      <Text variant='title'>{money(month.revenue)}</Text>
      {difference !== null && (
        <Text
          variant='hint'
          className={difference >= 0 ? 'text-green' : 'text-orange'}
        >
          {difference === 0
            ? 'Same as'
            : money(Math.abs(difference) / 100) +
              (difference > 0 ? ' more than' : ' less than')}{' '}
          {previousName}
        </Text>
      )}
      <View className='mt-2 flex-row items-end gap-2'>
        {chart.map((point) => (
          <View
            key={point.month}
            accessible
            accessibilityLabel={point.month + ' ' + money(point.revenue)}
            className='flex-1 gap-1.5'
          >
            <View
              className={cn(
                'rounded-md',
                point === month ? 'bg-foreground' : 'bg-input'
              )}
              style={{ height: Math.max(2, (76 * point.revenue) / peak) }}
            />
            <Text variant='hint' className='text-center'>
              {point.month}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

export function CollectFrom({
  customers,
}: {
  customers: Dashboard['customersWithDues'];
}) {
  return (
    <>
      <View className='flex-row items-center justify-between gap-2'>
        <Text variant='label'>Collect from</Text>
        <Text
          variant='link'
          onPress={() => router.navigate('/customers?filter=due')}
        >
          All dues
        </Text>
      </View>
      <Card>
        {!customers.length && <ListRow title='No customers with dues.' />}
        {customers.map((customer, index) => (
          <Fragment key={customer.id}>
            {index > 0 && <Separator />}
            <ListRow
              title={customer.companyName || customer.name}
              onPress={() => router.push(`/customers/${customer.id}`)}
              leading={
                <Tile className='rounded-full'>
                  <Text variant='label'>
                    {(customer.companyName || customer.name)
                      .split(' ')
                      .map((word) => word[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </Text>
                </Tile>
              }
              subtitle={
                customer.invoiceCount +
                (customer.invoiceCount === 1 ? ' bill' : ' bills')
              }
              trailing={
                <Text variant='amount' className='text-orange'>
                  {money(customer.dueAmount)}
                </Text>
              }
            />
          </Fragment>
        ))}
      </Card>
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
      name: statusLabel[status.name],
      value: money(status.value),
    })),
  ];
  return (
    <>
      <Text variant='label'>All time</Text>
      <Card>
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 && <Separator />}
            <View className='flex-row items-center gap-2 p-3.5'>
              {row.map((cell) => (
                <View key={cell.name} className='flex-1 gap-1'>
                  <Text variant='hint' adjustsFontSizeToFit numberOfLines={1}>
                    {cell.name}
                  </Text>
                  <Text
                    variant='amount'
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
      </Card>
    </>
  );
}
