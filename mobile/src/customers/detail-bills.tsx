import { useState, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import type { CustomerDetails, UnpaidInvoices } from '@/data/types';
import { invoiceNumberText, isSplitInsideGroup, money } from '@/format';
import { cn } from '@/lib/utils';
import { useFontScale } from '@/ui/font-scale';
import { ListRow } from '@/ui/list';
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
  const { width } = useWindowDimensions();
  const size = width + ' ' + useFontScale();
  // Take payment moves under the number at a size where the number would split inside its digits beside it.
  const [paymentBelowAt, setPaymentBelowAt] = useState<string | null>(null);
  const paymentBelow = paymentBelowAt === size;
  const payment = (
    <Button
      variant='secondary'
      size='sm'
      className={cn('min-h-12 shrink-0 px-3.5', paymentBelow && 'self-end')}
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
      {/* The date goes under the number when they do not fit on one line. */}
      <View className='flex-row items-center gap-3'>
        <View className='min-w-0 flex-1 flex-row flex-wrap items-baseline gap-x-1.5'>
          <Text
            variant='label'
            accessibilityLabel={number.spoken}
            onTextLayout={(event) => {
              const lines = event.nativeEvent.lines.map((line) => line.text);
              if (!paymentBelow && isSplitInsideGroup(lines)) setPaymentBelowAt(size);
            }}
          >
            {number.shown}
          </Text>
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
            <DueBillRow bill={bill} />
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
