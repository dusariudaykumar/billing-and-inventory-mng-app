import { Fragment } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import type { Invoice, InvoiceLine, UnpaidInvoices } from '@/data/types';
import { initials, money, toPaise } from '@/format';
import { cn } from '@/lib/utils';
import { ErrorCard } from '@/ui/feedback';
import { ListRow, Tile } from '@/ui/list';
import { billDate } from './days';
import { StatusBadge } from './status';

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
  if (!customer) return <Text>Customer unavailable.</Text>;
  const name = customer.companyName || customer.name;
  return (
    <Card>
      <ListRow
        title={name}
        subtitle={currentData && otherDues(currentData, bill._id)}
        leading={
          <Tile className='rounded-full'>
            <Text variant='label'>{initials(name)}</Text>
          </Tile>
        }
        trailing={<Icon as={ChevronRight} className='text-muted-foreground' />}
        onPress={() => router.push(`/customers/${customer._id}`)}
      />
      {error && <ErrorCard error={error} retry={refetch} />}
    </Card>
  );
}

function Amount({
  label,
  value,
  strong,
  className,
}: {
  label: string;
  value: string;
  strong?: boolean;
  className?: string;
}) {
  const variant = strong ? 'label' : 'default';
  return (
    <View className='flex-row items-center justify-between gap-2'>
      <Text variant={variant} className={className} numberOfLines={1}>
        {label}
      </Text>
      <Text
        variant={variant}
        numberOfLines={1}
        adjustsFontSizeToFit
        className={cn('shrink', className)}
      >
        {value}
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
  const balance = bill.status === 'Paid' ? 'text-green' : 'text-orange';
  return (
    <>
      <View className='items-center gap-[5px]'>
        <StatusBadge status={bill.status} />
        <Text
          variant='title'
          numberOfLines={1}
          adjustsFontSizeToFit
          className='text-[44px] leading-[65px]'
        >
          {money(bill.totalAmount)}
        </Text>
        <View className='flex-row flex-wrap justify-center'>
          {bill.dueAmount > 0 && (
            <>
              <Text variant='label' className={balance}>
                {money(bill.dueAmount)} due
              </Text>
              <Text variant='hint' className='leading-6'>
                {' · '}
              </Text>
            </>
          )}
          <Text variant='hint' className='leading-6'>
            {billDate(bill.invoiceDate)}
          </Text>
        </View>
      </View>
      <CustomerBalance bill={bill} />
      <Card>
        {bill.items.map((line, index) => (
          <Fragment key={index}>
            {index > 0 && <Separator />}
            <View className='flex-row items-center gap-3 px-4 py-3'>
              <View className='flex-1 gap-0.5'>
                <Text variant='label'>{line.name}</Text>
                <Text variant='hint'>{describeLine(line)}</Text>
              </View>
              <Text variant='amount'>{money(line.amount)}</Text>
            </View>
          </Fragment>
        ))}
      </Card>
      <Card className='gap-2.5 p-4'>
        <Amount label='Subtotal' value={money(subtotal / 100)} />
        {discount > 0 && (
          <Amount label='Discount' value={'− ' + money(discount)} />
        )}
        <Amount label='Total' value={money(bill.totalAmount)} strong />
        <Separator />
        <Amount
          label={
            bill.customerPaid && bill.paymentMethod
              ? 'Paid (' + bill.paymentMethod + ')'
              : 'Paid'
          }
          value={money(bill.customerPaid)}
        />
        <Amount
          label='Balance due'
          value={money(bill.dueAmount)}
          strong
          className={balance}
        />
      </Card>
      {!!bill.notes && (
        <Card className='gap-1 p-4'>
          <Text variant='label'>Note</Text>
          <Text>{bill.notes}</Text>
        </Card>
      )}
    </>
  );
}
