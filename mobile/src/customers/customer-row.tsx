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
import { mayFitBeside, placeCustomerAmount, type AmountPlace } from './row-layout';
import { billCount, lastBillText } from './words';
import { useFontScale } from '@/ui/font-scale';

/** Name and amount on line 1, detail and "due" on line 2; when the name needs more than two lines beside the amount, the amount moves to a line of its own. */
export function CustomerRow({
  customer,
  filter,
}: {
  customer: CustomerWithDues;
  filter: DueFilter;
}) {
  const { width } = useWindowDimensions();
  const fontScale = useFontScale();
  // The list reuses a row for another customer, and a size change needs a fresh measure.
  const layoutKey = [customer._id, fontScale, width].join(' ');
  const [placed, setPlaced] = useState({
    key: layoutKey,
    place: 'beside' as AmountPlace,
    triedBesideAgain: false,
  });
  const current =
    placed.key === layoutKey
      ? placed
      : { key: layoutKey, place: 'beside' as AmountPlace, triedBesideAgain: false };
  const place = current.place;
  // Android reports the lines and the boxes in either order; decide once all belong to this layout.
  const measured = useRef({ key: '', nameLines: 0, nameWidth: 0, textWidth: 0, amountWidth: 0 });
  function measure(change: Partial<Omit<typeof measured.current, 'key'>>) {
    if (measured.current.key !== layoutKey + place) {
      measured.current = { key: layoutKey + place, nameLines: 0, nameWidth: 0, textWidth: 0, amountWidth: 0 };
    }
    Object.assign(measured.current, change);
    const { nameLines, nameWidth, textWidth, amountWidth } = measured.current;
    if (!nameLines || !nameWidth) return;
    if (place === 'beside') {
      if (placeCustomerAmount({ nameLines, nameWidth, fontScale }) === 'below') {
        setPlaced({ ...current, place: 'below' });
      }
      return;
    }
    // A measure taken while the font or screen size was still changing can move a row below by mistake; try beside once.
    if (
      !current.triedBesideAgain &&
      amountWidth &&
      mayFitBeside({ textWidth, nameWidth, amountWidth, fontScale })
    ) {
      setPlaced({ ...current, place: 'beside', triedBesideAgain: true });
    }
  }

  const bills = filter === 'due' ? customer.dueBills : customer.bills;
  const detail = customer.lastBillDate
    ? billCount(bills) + ' · ' + lastBillText(customer.lastBillDate)
    : 'No bills yet';
  const owes = customer.dueAmount > 0;
  const amountBelow = place === 'below';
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
      className='bg-card min-h-[66px] justify-center px-4 py-3'
    >
      <View className='gap-0.5'>
        <View className='flex-row items-start gap-3'>
          <Text
            variant='label'
            className='min-w-0 flex-1'
            onLayout={(event: LayoutChangeEvent) =>
              measure({ nameWidth: event.nativeEvent.layout.width })
            }
            onTextLayout={(event: TextLayoutEvent) =>
              measure({
                nameLines: event.nativeEvent.lines.length,
                textWidth: event.nativeEvent.lines.reduce((sum, line) => sum + line.width, 0),
              })
            }
          >
            {customer.companyName}
          </Text>
          {!amountBelow && (
            <View className='shrink-0'>{amount}</View>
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
            <View
              onLayout={(event: LayoutChangeEvent) =>
                measure({ amountWidth: event.nativeEvent.layout.width })
              }
            >
              {amount}
            </View>
            {dueWord}
          </View>
        )}
      </View>
    </Pressable>
  );
}
