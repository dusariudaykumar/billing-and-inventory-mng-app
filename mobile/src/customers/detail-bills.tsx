import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import type { CustomerDetails, UnpaidInvoices } from '@/data/types';
import { invoiceNumberText, lineBreakMark, money } from '@/format';
import { cn } from '@/lib/utils';
import { ListRow } from '@/ui/list';
import { useOneLineWidths } from '@/ui/one-line-widths';
import { paymentFitsBesideNumber } from './row-layout';
import { shortDate } from './words';

function BillRow({
  id,
  title,
  children,
  trailing,
}: {
  id: string;
  title: string;
  children: ReactNode;
  trailing: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={() => router.push(`/bills/${id}`)}
      android_ripple={{ color: '#80808033' }}
      className='min-h-[66px] flex-row flex-wrap items-center gap-3 px-4 py-3'
    >
      <View className='min-w-[50%] flex-1 gap-0.5'>
        <Text variant='label'>
          {title}
        </Text>
        <Text variant='hint'>
          {children}
        </Text>
      </View>
      <View className='ml-auto shrink-0'>{trailing}</View>
    </Pressable>
  );
}

export function takePayment(billId: string) {
  router.push(`/bills/${billId}/pay`);
}

/** Bill number and date beside Take payment; the due and the bill total under them at full width. */
function DueBillRow({ bill }: { bill: UnpaidInvoices['invoices'][number] }) {
  const notPaid = bill.customerPaid <= 0;
  const number = invoiceNumberText(bill.invoiceNumber);
  const groups = number.shown.split(lineBreakMark);
  const groupWidths = useOneLineWidths(groups.length);
  const [rowWidth, setRowWidth] = useState(0);
  const [paymentWidth, setPaymentWidth] = useState(0);
  const isMeasured = groupWidths.isComplete && rowWidth > 0 && paymentWidth > 0;
  // Take payment moves under the number when a group of the number would not fit whole beside it.
  const paymentBelow =
    isMeasured &&
    !paymentFitsBesideNumber({ groupWidths: groupWidths.widths, rowWidth, paymentWidth });
  const payment = (
    <Button
      variant='secondary'
      size='sm'
      className={cn('min-h-12 shrink-0 px-3.5', paymentBelow && 'self-end')}
      onLayout={(event) => setPaymentWidth(event.nativeEvent.layout.width)}
      onPress={() => takePayment(bill.id)}
    >
      <Text>Take payment</Text>
    </Button>
  );
  return (
    <Pressable
      accessibilityRole='button'
      onPress={() => router.push(`/bills/${bill.id}`)}
      android_ripple={{ color: '#80808033' }}
      className='gap-1 px-4 py-3'
    >
      {/* Each group of the number drawn on one line at the current font size; a font size change redraws them. */}
      <View
        pointerEvents='none'
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
        className='absolute left-0 top-0 w-[2000px] flex-row items-start opacity-0'
      >
        {groups.map((group, index) => (
          <Text key={index} variant='label' onLayout={groupWidths.onLayout(index)}>
            {group}
          </Text>
        ))}
      </View>
      {/* The date goes under the number when they do not fit on one line. */}
      <View
        className='flex-row items-center gap-3'
        onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
      >
        <View className='min-w-0 flex-1 flex-row flex-wrap items-baseline gap-x-1.5'>
          <Text variant='label'>{number.shown}</Text>
          <Text variant='hint'>{shortDate(bill.date)}</Text>
        </View>
        {!paymentBelow && payment}
      </View>
      {/* Each fact stays whole; a line break falls only between them. */}
      <View className='flex-row flex-wrap gap-x-1.5'>
        <Text variant='hint' className={notPaid ? 'text-red' : 'text-orange'}>
          {notPaid ? 'Not paid' : money(bill.dueAmount) + ' due'}
        </Text>
        <Text variant='hint'>
          {(notPaid ? '· Bill ' : 'of ') + money(bill.totalAmount)}
        </Text>
      </View>
      {paymentBelow && payment}
    </Pressable>
  );
}

export function DueBills({
  invoices,
}: {
  invoices: UnpaidInvoices['invoices'];
}) {
  if (!invoices.length) return null;
  return (
    <>
      <Text variant='heading' className='text-lg'>
        Bills with dues
      </Text>
      <Card>
        {invoices.map((bill, index) => (
          <View key={bill.id}>
            {index > 0 && <Separator />}
            <DueBillRow key={bill.invoiceNumber} bill={bill} />
          </View>
        ))}
      </Card>
    </>
  );
}

export function PaidBills({
  bills,
  paidCount,
}: {
  bills: CustomerDetails['paidSales'];
  paidCount: number;
}) {
  return (
    <>
      <View className='flex-row items-center justify-between'>
        <Text variant='heading' className='text-lg'>
          Paid bills
        </Text>
        {paidCount > bills.length && (
          <Text variant='hint'>{'Last ' + bills.length + ' shown'}</Text>
        )}
      </View>
      <Card>
        {!bills.length && <ListRow title='No paid bills yet.' />}
        {bills.map((bill, index) => (
          <View key={bill.id}>
            {index > 0 && <Separator />}
            <BillRow
              id={bill.id}
              title={invoiceNumberText(bill.invoiceNumber).shown}
              trailing={
                <View className='items-end gap-1'>
                  <Text variant='amount'>{money(bill.amount)}</Text>
                  <Badge variant='success' className='self-end'>
                    <Text>Paid</Text>
                  </Badge>
                </View>
              }
            >
              {shortDate(bill.date) +
                ' · ' +
                bill.itemCount +
                (bill.itemCount === 1 ? ' item' : ' items')}
            </BillRow>
          </View>
        ))}
      </Card>
    </>
  );
}
