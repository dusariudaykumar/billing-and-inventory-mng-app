import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import type { CustomerDetails, UnpaidInvoices } from '@/data/types';
import { money } from '@/format';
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
        <Text variant='label' numberOfLines={1}>
          {title}
        </Text>
        <Text variant='hint' numberOfLines={1}>
          {children}
        </Text>
      </View>
      <View className='ml-auto shrink-0'>{trailing}</View>
    </Pressable>
  );
}

function billTitle(invoiceNumber: string, date: string) {
  return '#' + invoiceNumber + ' · ' + shortDate(date);
}

export function takePayment(billId: string) {
  router.push(`/bills/${billId}/pay`);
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
        {invoices.map((bill, index) => {
          const notPaid = bill.customerPaid <= 0;
          return (
            <View key={bill.id}>
              {index > 0 && <Separator />}
              <BillRow
                id={bill.id}
                title={billTitle(bill.invoiceNumber, bill.date)}
                trailing={
                  <Button
                    variant='secondary'
                    size='sm'
                    className='px-3.5'
                    onPress={() => takePayment(bill.id)}
                  >
                    <Text>Take payment</Text>
                  </Button>
                }
              >
                <Text
                  variant='hint'
                  className={notPaid ? 'text-red' : 'text-orange'}
                >
                  {notPaid ? 'not paid' : money(bill.dueAmount) + ' due'}
                </Text>
                {' · Bill ' + money(bill.totalAmount)}
              </BillRow>
            </View>
          );
        })}
      </Card>
    </>
  );
}

export function PaidBills({ bills }: { bills: CustomerDetails['paidSales'] }) {
  return (
    <>
      <View className='flex-row items-center justify-between'>
        <Text variant='heading' className='text-lg'>
          Paid bills
        </Text>
        {bills.length > 0 && <Text variant='hint'>Last 10 shown</Text>}
      </View>
      <Card>
        {!bills.length && <ListRow title='No paid bills yet.' />}
        {bills.map((bill, index) => (
          <View key={bill.id}>
            {index > 0 && <Separator />}
            <BillRow
              id={bill.id}
              title={billTitle(bill.invoiceNumber, bill.date)}
              trailing={
                <View className='items-end gap-1'>
                  <Text variant='amount'>{money(bill.amount)}</Text>
                  <Badge variant='success' className='self-end'>
                    <Text>Paid</Text>
                  </Badge>
                </View>
              }
            >
              {bill.itemCount + (bill.itemCount === 1 ? ' item' : ' items')}
            </BillRow>
          </View>
        ))}
      </Card>
    </>
  );
}
