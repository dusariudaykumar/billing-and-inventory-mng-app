import { Fragment } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { CustomerDetails, UnpaidInvoices } from '@/data/types';
import { money } from '@/format';
import { Button } from '@/ui/controls';
import { Divider, ListRow } from '@/ui/list';
import { color, ui } from '@/ui/theme';
import { shortDate } from './words';

function BillRow({
  id,
  title,
  children,
  trailing,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
  trailing: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={() => router.push(`/bills/${id}`)}
      android_ripple={{ color: color.line }}
      style={[
        ui.row,
        { minHeight: 66, paddingHorizontal: 16, paddingVertical: 12 },
      ]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={ui.label} numberOfLines={1}>
          {title}
        </Text>
        <Text style={ui.hint} numberOfLines={1}>
          {children}
        </Text>
      </View>
      {trailing}
    </Pressable>
  );
}

function billTitle(invoiceNumber: string, date: string) {
  return '#' + invoiceNumber + ' · ' + shortDate(date);
}

export function DueBills({
  invoices,
}: {
  invoices: UnpaidInvoices['invoices'];
}) {
  if (!invoices.length) return null;
  return (
    <>
      <Text style={[ui.heading, { fontSize: 18 }]}>Bills with dues</Text>
      <View style={ui.card}>
        {invoices.map((bill, index) => {
          const notPaid = bill.customerPaid <= 0;
          return (
            <Fragment key={bill.id}>
              {index > 0 && <Divider />}
              <BillRow
                id={bill.id}
                title={billTitle(bill.invoiceNumber, bill.date)}
                trailing={
                  <Button
                    label='Take payment'
                    variant='secondary'
                    style={{ minHeight: 44, paddingHorizontal: 14 }}
                    onPress={() => router.push(`/bills/${bill.id}/pay`)}
                  />
                }
              >
                Bill {money(bill.totalAmount)} ·{' '}
                <Text style={{ color: notPaid ? color.red : color.orange }}>
                  {notPaid ? 'not paid' : money(bill.dueAmount) + ' due'}
                </Text>
              </BillRow>
            </Fragment>
          );
        })}
      </View>
    </>
  );
}

export function PaidBills({ bills }: { bills: CustomerDetails['paidSales'] }) {
  return (
    <>
      <View style={ui.spread}>
        <Text style={[ui.heading, { fontSize: 18 }]}>Paid bills</Text>
        {bills.length > 0 && <Text style={ui.hint}>Last 10 shown</Text>}
      </View>
      <View style={ui.card}>
        {!bills.length && <ListRow title='No paid bills yet.' />}
        {bills.map((bill, index) => (
          <Fragment key={bill.id}>
            {index > 0 && <Divider />}
            <BillRow
              id={bill.id}
              title={billTitle(bill.invoiceNumber, bill.date)}
              trailing={
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={ui.amount}>{money(bill.amount)}</Text>
                  <Text
                    style={[
                      ui.label,
                      {
                        fontSize: 13,
                        color: color.green,
                        backgroundColor: color.mint,
                        paddingHorizontal: 9,
                        paddingVertical: 2,
                        borderRadius: 12,
                      },
                    ]}
                  >
                    Paid
                  </Text>
                </View>
              }
            >
              {bill.itemCount + (bill.itemCount === 1 ? ' item' : ' items')}
            </BillRow>
          </Fragment>
        ))}
      </View>
    </>
  );
}
