import { Fragment } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import ArrowDown from 'lucide-react-native/icons/arrow-down';
import ArrowUp from 'lucide-react-native/icons/arrow-up';
import type { Dashboard } from '@/data/types';
import { initials, money, toPaise, statusLabel, wholeRupees } from '@/format';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { StackedList, StackedRow, Tile } from '@/ui/list';

/** A Home section heading with its "All …" link, which keeps a 48 dp touch target. */
/** The note in place of an empty list; muted, so it does not read as a row of data. */
export function EmptyNote({ children }: { children: string }) {
  return (
    <Text variant='hint' className='px-4 py-4'>
      {children}
    </Text>
  );
}

export function SectionTitle({
  title,
  link,
  onPress,
}: {
  title: string;
  /** Leave out when the list is empty: the link would open nothing. */
  link?: string;
  onPress: () => void;
}) {
  return (
    <View className='min-h-6 flex-row items-center justify-between gap-2'>
      <Text variant='label'>{title}</Text>
      {link && (
      <Pressable
        accessibilityRole='link'
        onPress={onPress}
        className='-my-3 min-h-12 justify-center pl-4'
      >
        <Text variant='link'>{link}</Text>
      </Pressable>
      )}
    </View>
  );
}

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
  // Kept short so the Running low heading and its link clear the floating New bill button on first view.
  const chartHeight = 52;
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
        <View className='flex-row items-start gap-1'>
          {difference !== 0 && (
            <Icon
              as={difference > 0 ? ArrowUp : ArrowDown}
              size={16}
              // Centred on the first line of the hint.
              className={cn('mt-0.5', difference > 0 ? 'text-green' : 'text-orange')}
            />
          )}
          <Text
            variant='hint'
            className={cn(
              'min-w-0 flex-1',
              difference >= 0 ? 'text-green' : 'text-orange',
            )}
          >
            {comparison(difference, previousName)}
          </Text>
        </View>
      )}
      <View className='mt-1 flex-row items-end gap-2'>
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
                point === month ? 'bg-foreground' : 'bg-input',
              )}
              style={{ height: Math.max(2, (chartHeight * point.revenue) / peak) }}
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

// The phrase after the amount never breaks, so the month is not left alone on a line.
function comparison(differenceInPaise: number, month: string) {
  const phrase = (words: string) => words.replaceAll(' ', '\u00A0');
  if (differenceInPaise === 0) return phrase('Same as ' + month);
  return (
    wholeRupees(Math.abs(differenceInPaise) / 100) +
    ' ' +
    phrase((differenceInPaise > 0 ? 'more than ' : 'less than ') + month)
  );
}

export function CollectFrom({
  customers,
}: {
  customers: Dashboard['customersWithDues'];
}) {
  return (
    <>
      <SectionTitle
        title='Collect from'
        link={customers.length ? 'All dues' : undefined}
        onPress={() => router.navigate('/customers?filter=due')}
      />
      <Card>
        {!customers.length && <EmptyNote>No customers with dues.</EmptyNote>}
        <StackedList>
        {customers.map((customer, index) => (
          <Fragment key={customer.id}>
            {index > 0 && <Separator />}
            <StackedRow
              title={customer.companyName || customer.name}
              onPress={() => router.push(`/customers/${customer.id}`)}
              leading={
                <Tile className='rounded-full'>
                  <Text variant='label'>
                    {initials(customer.companyName || customer.name)}
                  </Text>
                </Tile>
              }
              detail={
                customer.invoiceCount +
                (customer.invoiceCount === 1 ? ' bill' : ' bills')
              }
              aside={
                <Text variant='amount' className='text-orange text-right'>
                  {money(customer.dueAmount)}
                  {/* One unit with its amount, so a long amount moves to its own line whole, at the right. */}
                  <Text variant='hint'>{'\u00A0due'}</Text>
                </Text>
              }
            />
          </Fragment>
        ))}
        </StackedList>
      </Card>
    </>
  );
}

export function Totals({ data }: { data: Dashboard }) {
  const { stats, revenueStatus } = data;
  const facts = [
    { name: 'Revenue', value: money(stats.totalRevenue) },
    { name: 'Customers', value: String(stats.totalCustomers) },
    { name: 'Items', value: String(stats.totalItems) },
    ...revenueStatus.map((status) => ({
      name: statusLabel[status.name],
      value: money(status.value),
    })),
  ];
  return (
    <>
      <Text variant='label'>All time</Text>
      <Card>
        {facts.map((fact, index) => (
          <Fragment key={fact.name}>
            {index > 0 && <Separator />}
            {/* When the label and the amount do not fit on one line, the amount moves under the label. */}
            <View className='flex-row flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-4 py-3'>
              <Text variant='hint'>{fact.name}</Text>
              <Text variant='amount' className='ml-auto'>
                {fact.value}
              </Text>
            </View>
          </Fragment>
        ))}
      </Card>
    </>
  );
}
