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
import { fitCustomerRow, type CustomerRowStep } from './row-layout';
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
  // Widths are the row's layout, which a reused row keeps; the line widths belong to one name.
  const nameWidth = useRef({ step: -1, width: 0 });
  const amountWidth = useRef(0);
  const textWidth = useRef({ id: customer._id, width: 0 });
  function measure(change: { name?: number; amount?: number; text?: number }) {
    if (change.name) nameWidth.current = { step, width: change.name };
    if (change.amount) amountWidth.current = change.amount;
    if (change.text) textWidth.current = { id: customer._id, width: change.text };
    const text =
      textWidth.current.id === customer._id ? textWidth.current.width : 0;
    // A reused row's width from another layout step is stale until its next onLayout.
    if (!text || nameWidth.current.step !== step || !amountWidth.current) return;
    const next = fitCustomerRow({
      step,
      nameWidth: nameWidth.current.width,
      textWidth: text,
      amountWidth: amountWidth.current,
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
              measure({ name: event.nativeEvent.layout.width })
            }
            onTextLayout={(event: TextLayoutEvent) =>
              measure({
                text: event.nativeEvent.lines.reduce(
                  (sum, line) => sum + line.width,
                  0
                ),
              })
            }
          >
            {customer.companyName}
          </Text>
          {!amountBelow && (
            <View
              className='shrink-0'
              onLayout={(event: LayoutChangeEvent) =>
                measure({ amount: event.nativeEvent.layout.width })
              }
            >
              {amount}
            </View>
          )}
        </View>
        <View className='flex-row items-start gap-3'>
          <Text variant='hint' className='min-w-0 flex-1'>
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
