import { Fragment, useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import { router } from 'expo-router';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import type { Invoice, InvoiceLine, UnpaidInvoices } from '@/data/types';
import { initials, money, toPaise } from '@/format';
import { Chip } from '@/bill/parts';
import { cn } from '@/lib/utils';
import { ErrorCard } from '@/ui/feedback';
import { Tile } from '@/ui/list';
import { billDate } from './days';
import { StatusBadge } from './status';

const keepTogether = (text: string) => text.replace(/ /g, '\u00A0');

function otherDues(data: UnpaidInvoices, id: string) {
  const others = data.invoices.filter((invoice) => invoice.id !== id);
  if (!others.length) return 'No other dues';
  const due = others.reduce(
    (sum, invoice) => sum + toPaise(invoice.dueAmount),
    0
  );
  const count =
    others.length === 1 ? '1 other bill' : others.length + ' other bills';
  return `Owes ${keepTogether(money(due / 100))} on ${keepTogether(count)}`;
}

// The web's own rule: a custom line with quantity 0 is a Service, above 0 a Custom item.
function lineChip(line: InvoiceLine) {
  if (!line.isCustomService) return null;
  return line.quantity === 0 ? 'Service' : 'Custom item';
}

function describeLine(line: InvoiceLine) {
  if (line.isCustomService && line.quantity === 0) return null;
  // Web bills can have a flat fee for several pieces.
  if (
    line.isCustomService &&
    toPaise(line.sellingPrice * line.quantity) !== toPaise(line.amount)
  ) {
    return 'Qty ' + line.quantity;
  }
  const price = money(line.sellingPrice) + ' × ';
  return line.isCustomService
    ? price + line.quantity
    : price + keepTogether(line.quantity + ' ' + line.units);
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
      <Pressable
        accessibilityRole='button'
        onPress={() => router.push(`/customers/${customer._id}`)}
        android_ripple={{ color: '#80808033' }}
        className='bg-card gap-1.5 px-4 py-3'
      >
        <View className='flex-row items-center gap-3'>
          <Tile className='rounded-full'>
            <Text variant='label'>{initials(name)}</Text>
          </Tile>
          <Text variant='label' numberOfLines={2} className='min-w-0 flex-1'>
            {name}
          </Text>
          <Icon as={ChevronRight} className='text-muted-foreground' />
        </View>
        {/* Full width under the name, so every digit and the bill count stay readable. */}
        {currentData && (
          <Text variant='hint'>{otherDues(currentData, bill._id)}</Text>
        )}
      </Pressable>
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
    <View className='flex-row flex-wrap items-center justify-between gap-x-2'>
      <Text variant={variant} className={className}>
        {label}
      </Text>
      {/* ml-auto keeps the amount on the right when it wraps under the label. */}
      <Text variant={variant} className={cn('ml-auto', className)}>
        {value}
      </Text>
    </View>
  );
}

// One line with a dot when the due and the date fit; otherwise the date gets its own line.
function DueAndDate({
  due,
  date,
  className,
}: {
  due: string | null;
  date: string;
  className: string;
}) {
  const [widths, setWidths] = useState({ row: 0, due: 0, dot: 0, date: 0 });
  const measure = (key: keyof typeof widths) => (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    setWidths((current) =>
      current[key] === width ? current : { ...current, [key]: width }
    );
  };
  const fitsOneLine = widths.due + widths.dot + widths.date <= widths.row;
  return (
    <View
      onLayout={measure('row')}
      className={cn(
        'items-center justify-center self-stretch',
        fitsOneLine ? 'flex-row' : 'flex-col'
      )}
    >
      {due && (
        <>
          <Text variant='label' onLayout={measure('due')} className={className}>
            {keepTogether(due)}
          </Text>
          <Text
            variant='hint'
            onLayout={measure('dot')}
            className={cn('leading-6', !fitsOneLine && 'absolute opacity-0')}
          >
            {' · '}
          </Text>
        </>
      )}
      <Text variant='hint' onLayout={measure('date')} className='leading-6'>
        {keepTogether(date)}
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
        <DueAndDate
          due={bill.dueAmount > 0 ? money(bill.dueAmount) + ' due' : null}
          date={billDate(bill.invoiceDate)}
          className={balance}
        />
      </View>
      <CustomerBalance bill={bill} />
      <Card>
        {bill.items.map((line, index) => {
          const chip = lineChip(line);
          const detail = describeLine(line);
          return (
            <Fragment key={index}>
              {index > 0 && <Separator />}
              <View className='gap-0.5 px-4 py-3'>
                <View className='flex-row items-start gap-3'>
                  <View className='flex-1 flex-row flex-wrap items-center gap-x-2 gap-y-1'>
                    <Text variant='label' numberOfLines={2}>
                      {line.name}
                    </Text>
                    {chip && <Chip label={chip} />}
                  </View>
                  <Text variant='amount' numberOfLines={1} className='shrink-0'>
                    {money(line.amount)}
                  </Text>
                </View>
                {detail && <Text variant='hint'>{detail}</Text>}
              </View>
            </Fragment>
          );
        })}
      </Card>
      <Card className='gap-2.5 p-4'>
        <Amount label='Subtotal' value={money(subtotal / 100)} />
        {discount > 0 && (
          <Amount label='Discount' value={'− ' + money(discount)} />
        )}
        <Amount label='Total' value={money(bill.totalAmount)} strong />
        <Separator />
        {/* The bill keeps only the last method, so a method here would be wrong for mixed payments. */}
        <Amount label='Paid' value={money(bill.customerPaid)} />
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
