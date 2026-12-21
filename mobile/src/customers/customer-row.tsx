import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { Text } from '@/components/ui/text';
import type { CustomerWithDues, DueFilter } from '@/data/types';
import { money } from '@/format';
import { Avatar } from './avatar';
import { customerRowLayout } from './row-layout';
import { billCount, lastBillText } from './words';

function useWidth() {
  const [width, setWidth] = useState(0);
  return [
    width,
    (event: { nativeEvent: { layout: { width: number } } }) =>
      setWidth(event.nativeEvent.layout.width),
  ] as const;
}

/** Name and amount on line 1, detail and "due" on line 2; a long name or amount takes the initials' room, then a line of its own. */
export function CustomerRow({
  customer,
  filter,
}: {
  customer: CustomerWithDues;
  filter: DueFilter;
}) {
  const { fontScale } = useWindowDimensions();
  const [outerWidth, onRowLayout] = useWidth();
  // px-4 on both sides.
  const rowWidth = outerWidth && outerWidth - 32;
  const [amountWidth, onAmountLayout] = useWidth();
  const [dueWordWidth, onDueWordLayout] = useWidth();
  const bills = filter === 'due' ? customer.dueBills : customer.bills;
  const detail = customer.lastBillDate
    ? billCount(bills) + ' · ' + lastBillText(customer.lastBillDate)
    : 'No bills yet';
  const owes = customer.dueAmount > 0;
  const layout =
    rowWidth && amountWidth
      ? customerRowLayout({ rowWidth, amountWidth, dueWordWidth, detail, fontScale })
      : { avatar: true, amountBelow: false };

  const amount = owes ? (
    <Text
      variant='amount'
      className='text-orange'
      onLayout={onAmountLayout}
    >
      {money(customer.dueAmount)}
    </Text>
  ) : (
    <Text variant='hint' onLayout={onAmountLayout}>
      No dues
    </Text>
  );
  const dueWord = owes && (
    <Text variant='hint' onLayout={onDueWordLayout}>
      due
    </Text>
  );

  return (
    <Pressable
      accessibilityRole='button'
      onPress={() => router.push(`/customers/${customer._id}`)}
      android_ripple={{ color: '#80808033' }}
      onLayout={onRowLayout}
      className='bg-card min-h-[66px] flex-row items-center gap-3 px-4 py-3'
    >
      {layout.avatar && <Avatar name={customer.companyName} />}
      <View className='min-w-0 flex-1 gap-0.5'>
        <View className='flex-row items-start gap-3'>
          <Text variant='label' numberOfLines={2} className='min-w-0 flex-1'>
            {customer.companyName}
          </Text>
          {!layout.amountBelow && <View className='shrink-0'>{amount}</View>}
        </View>
        <View className='flex-row items-start gap-3'>
          <Text variant='hint' className='min-w-0 flex-1'>
            {detail}
          </Text>
          {!layout.amountBelow && dueWord}
        </View>
        {layout.amountBelow && (
          <View className='flex-row items-baseline justify-end gap-1'>
            {amount}
            {dueWord}
          </View>
        )}
      </View>
    </Pressable>
  );
}
