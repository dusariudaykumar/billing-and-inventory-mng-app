import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import type { BillPage } from '@/data/types';
import { invoiceNumberText, money } from '@/format';
import { cn } from '@/lib/utils';
import { dayLabel } from './days';
import { FittingParts } from './fitting-parts';
import { NameAndAmount } from './name-and-amount';
import { dayTotalLabel, matchedPhone } from './row-words';
import { StatusBadge } from './status';

type Bill = BillPage['sales'][number];

export function DayHeader({
  day,
  total,
  search,
}: {
  day: string;
  total: number;
  search: string;
}) {
  const label = dayLabel(day);
  const totalLabel = dayTotalLabel(label, !!search);
  return (
    <View className='flex-row flex-wrap items-center justify-between gap-x-2 pb-2.5 pt-5'>
      <Text variant='label'>{label}</Text>
      {/* ml-auto keeps the total on the right when it wraps under the day; the amount never splits. */}
      <View className='ml-auto flex-row flex-wrap items-center justify-end gap-x-1'>
        {!!totalLabel && <Text variant='hint'>{totalLabel}</Text>}
        <Text variant='hint' numberOfLines={1}>
          {money(total)}
        </Text>
      </View>
    </View>
  );
}

// Name and amount, then detail and status chip, so each stays whole.
export function BillCard({
  bill,
  first,
  last,
  search,
}: {
  bill: Bill;
  first: boolean;
  last: boolean;
  search: string;
}) {
  const customer = bill.customerInfo;
  const count = bill.items.length;
  const phone = matchedPhone(
    search,
    bill.invoiceNumber,
    customer?.contactDetails?.phone
  );
  const parts = [
    invoiceNumberText(bill.invoiceNumber).shown,
    ...(phone ? [' · ' + phone] : []),
    ' · ' + count + (count === 1 ? ' item' : ' items'),
  ];
  return (
    <Card
      className={cn(
        !first && 'rounded-t-none',
        !last && 'rounded-b-none border-b-0'
      )}
    >
      <Pressable
        accessibilityRole='button'
        onPress={() => router.push(`/bills/${bill._id}`)}
        android_ripple={{ color: '#80808033' }}
        className='bg-card min-h-[66px] gap-1 px-4 py-3'
      >
        <NameAndAmount
          name={customer?.companyName || customer?.name || 'Customer deleted'}
          amount={money(bill.totalAmount)}
          nameLines={2}
          nameClassName={cn(!customer && 'font-body text-muted-foreground')}
        />
        <View className='flex-row flex-wrap items-center gap-x-3 gap-y-1'>
          <FittingParts parts={parts} />
          <View className='ml-auto shrink-0'>
            <StatusBadge status={bill.status} due={bill.dueAmount} />
          </View>
        </View>
      </Pressable>
    </Card>
  );
}
