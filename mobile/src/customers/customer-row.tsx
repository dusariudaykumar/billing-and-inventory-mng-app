import { useRef, useState } from 'react';
import {
  Pressable,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type TextLayoutEvent,
} from 'react-native';
import { router } from 'expo-router';
import { Text } from '@/components/ui/text';
import type { CustomerWithDues, DueFilter } from '@/data/types';
import { money } from '@/format';
import { Avatar } from './avatar';
import { nextCustomerRowStep, type CustomerRowStep } from './row-layout';
import { billCount, lastBillText } from './words';

/** Name and amount on line 1, detail and "due" on line 2; a long name or amount takes the initials' room, then the amount moves to a line of its own. */
export function CustomerRow({
  customer,
  filter,
}: {
  customer: CustomerWithDues;
  filter: DueFilter;
}) {
  const { fontScale } = useWindowDimensions();
  // Keyed by customer: the list reuses a row for another customer.
  const [fitted, setFitted] = useState({ id: customer._id, step: 0 as CustomerRowStep });
  const step = fitted.id === customer._id ? fitted.step : 0;
  // The name's width is the row's layout, which a reused row keeps; line counts belong to one customer and step.
  const nameWidth = useRef(0);
  const linesKey = customer._id + ':' + step;
  const lines = useRef({ key: linesKey, name: 0, detail: 0 });
  function measure(change: { name?: number; detail?: number; width?: number }) {
    if (change.width) nameWidth.current = change.width;
    const current =
      lines.current.key === linesKey
        ? lines.current
        : { key: linesKey, name: 0, detail: 0 };
    lines.current = {
      ...current,
      name: change.name ?? current.name,
      detail: change.detail ?? current.detail,
    };
    const { name, detail } = lines.current;
    if (!name || !detail || !nameWidth.current) return;
    const next = nextCustomerRowStep(step, {
      nameLines: name,
      nameWidth: nameWidth.current,
      detailLines: detail,
      fontScale,
    });
    if (next !== step) setFitted({ id: customer._id, step: next });
  }

  const bills = filter === 'due' ? customer.dueBills : customer.bills;
  const detail = customer.lastBillDate
    ? billCount(bills) + ' · ' + lastBillText(customer.lastBillDate)
    : 'No bills yet';
  const owes = customer.dueAmount > 0;
  const amountBelow = step === 2;
  const amount = owes ? (
    <Text variant='amount' className='text-orange'>
      {money(customer.dueAmount)}
    </Text>
  ) : (
    <Text variant='hint'>No dues</Text>
  );
  const dueWord = owes && <Text variant='hint'>due</Text>;

  return (
    <Pressable
      accessibilityRole='button'
      onPress={() => router.push(`/customers/${customer._id}`)}
      android_ripple={{ color: '#80808033' }}
      className='bg-card min-h-[66px] flex-row items-center gap-3 px-4 py-3'
    >
      {step === 0 && <Avatar name={customer.companyName} />}
      <View className='min-w-0 flex-1 gap-0.5'>
        <View className='flex-row items-start gap-3'>
          <Text
            variant='label'
            className='min-w-0 flex-1'
            onLayout={(event: LayoutChangeEvent) =>
              measure({ width: event.nativeEvent.layout.width })
            }
            onTextLayout={(event: TextLayoutEvent) =>
              measure({ name: event.nativeEvent.lines.length })
            }
          >
            {customer.companyName}
          </Text>
          {!amountBelow && <View className='shrink-0'>{amount}</View>}
        </View>
        <View className='flex-row items-start gap-3'>
          <Text
            variant='hint'
            className='min-w-0 flex-1'
            onTextLayout={(event: TextLayoutEvent) =>
              measure({ detail: event.nativeEvent.lines.length })
            }
          >
            {detail}
          </Text>
          {!amountBelow && dueWord}
        </View>
        {amountBelow && (
          <View className='flex-row items-baseline justify-end gap-1'>
            {amount}
            {dueWord}
          </View>
        )}
      </View>
    </Pressable>
  );
}
