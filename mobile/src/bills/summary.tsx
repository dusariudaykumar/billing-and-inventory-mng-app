import { Fragment } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { api } from '@/data/api';
import type { Invoice, InvoiceLine, UnpaidInvoices } from '@/data/types';
import { money, toPaise } from '@/format';
import { ErrorCard } from '@/ui/feedback';
import { Divider, ListRow } from '@/ui/list';
import { color, ui } from '@/ui/theme';
import { billDate } from './days';
import { BillStatus } from './status';

function otherDues(data: UnpaidInvoices, id: string) {
  const others = data.invoices.filter((invoice) => invoice.id !== id);
  if (!others.length) return 'No other dues';
  const due = others.reduce(
    (sum, invoice) => sum + toPaise(invoice.dueAmount),
    0
  );
  const count =
    others.length === 1 ? '1 other bill' : others.length + ' other bills';
  return `Owes ${money(due / 100)} on ${count}`;
}

function describeLine(line: InvoiceLine) {
  // Web bills can have a flat service fee for several pieces.
  if (
    line.isCustomService &&
    toPaise(line.sellingPrice * line.quantity) !== toPaise(line.amount)
  ) {
    return line.quantity ? 'Service · Qty ' + line.quantity : 'Service';
  }
  const price = money(line.sellingPrice) + ' × ' + line.quantity;
  return line.isCustomService ? 'Service · ' + price : price + ' ' + line.units;
}

function CustomerBalance({ bill }: { bill: Invoice }) {
  const customer = bill.customerId;
  const { currentData, error, refetch } = api.useUnpaidInvoicesQuery(
    customer?._id ?? '',
    { skip: !customer }
  );
  if (!customer) return <Text style={ui.body}>Customer unavailable.</Text>;
  const name = customer.companyName || customer.name;
  return (
    <View style={ui.card}>
      <ListRow
        title={name}
        subtitle={currentData && otherDues(currentData, bill._id)}
        leading={
          <View style={[ui.tile, { borderRadius: 21 }]}>
            <Text style={ui.label}>
              {name
                .split(' ')
                .map((word) => word[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </Text>
          </View>
        }
        trailing={<ChevronRight color={color.subtle} size={20} />}
        onPress={() => router.push(`/customers/${customer._id}`)}
      />
      {error && <ErrorCard error={error} retry={refetch} />}
    </View>
  );
}

function Amount({
  label,
  amount,
  strong,
  tint,
}: {
  label: string;
  amount: number;
  strong?: boolean;
  tint?: string;
}) {
  const style = [
    strong ? ui.label : ui.body,
    tint ? { color: tint } : undefined,
  ];
  return (
    <View style={ui.spread}>
      <Text style={style} numberOfLines={1}>
        {label}
      </Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[style, { flexShrink: 1 }]}
      >
        {money(amount)}
      </Text>
    </View>
  );
}

export function BillSummary({ bill }: { bill: Invoice }) {
  const discount = bill.discount ?? 0;
  const subtotal = bill.items.reduce(
    (sum, line) => sum + toPaise(line.amount),
    0
  );
  const balanceColor = bill.status === 'Paid' ? color.green : color.orange;
  return (
    <>
      <View style={{ alignItems: 'center', gap: 5 }}>
        <BillStatus status={bill.status} />
        <Text
          style={[ui.title, { fontSize: 44 }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {money(bill.totalAmount)}
        </Text>
        {bill.dueAmount > 0 && (
          <Text style={[ui.label, { color: balanceColor }]}>
            {money(bill.dueAmount)} due
          </Text>
        )}
        <Text style={ui.hint}>{billDate(bill.invoiceDate)}</Text>
      </View>
      <CustomerBalance bill={bill} />
      <View style={ui.card}>
        {bill.items.map((line, index) => (
          <Fragment key={index}>
            {index > 0 && <Divider />}
            <View
              style={[ui.row, { paddingHorizontal: 16, paddingVertical: 12 }]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={ui.label}>{line.name}</Text>
                <Text style={ui.hint}>{describeLine(line)}</Text>
              </View>
              <Text style={ui.amount}>{money(line.amount)}</Text>
            </View>
          </Fragment>
        ))}
      </View>
      <View style={[ui.card, { padding: 16, gap: 10 }]}>
        <Amount label='Subtotal' amount={subtotal / 100} />
        <Amount label='Discount' amount={-discount} />
        <Amount label='Total' amount={bill.totalAmount} strong />
        <Divider />
        <Amount
          label={
            bill.customerPaid && bill.paymentMethod
              ? 'Paid (' + bill.paymentMethod + ')'
              : 'Paid'
          }
          amount={bill.customerPaid}
        />
        <Amount
          label='Balance due'
          amount={bill.dueAmount}
          strong
          tint={balanceColor}
        />
      </View>
      {!!bill.notes && (
        <View style={[ui.card, { padding: 16, gap: 4 }]}>
          <Text style={ui.label}>Note</Text>
          <Text style={ui.body}>{bill.notes}</Text>
        </View>
      )}
    </>
  );
}
