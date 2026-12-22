import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import Plus from 'lucide-react-native/icons/plus';
import Pencil from 'lucide-react-native/icons/pencil';
import Truck from 'lucide-react-native/icons/truck';
import Calendar from 'lucide-react-native/icons/calendar';
import NotebookPen from 'lucide-react-native/icons/notebook-pen';
import Hash from 'lucide-react-native/icons/hash';
import { api } from '@/data/api';
import { isCustomerDeleted } from '@/data/customer-status';
import { useReloadOnReturn } from '@/data/reload-on-return';
import { invoiceNumberText, money } from '@/format';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { Tile } from '@/ui/list';
import { addShopDays, monthsShort, sameShopDay, shopDay } from './shop-date';
import {
  billSubtotal,
  billTotal,
  customerTitle,
  lineAmount,
  usualPriceChange,
  type BillMode,
  type Draft,
  type Line,
} from './draft';
import {
  LineName,
  CollapsingRow,
  formatPhone,
  Initials,
  rateText,
  RollingText,
} from './parts';

export type DetailSheet = 'discount' | 'vehicle' | 'date' | 'note' | 'number';

function dateLabel(iso: string) {
  const date = shopDay(new Date(iso));
  const today = shopDay(new Date());
  const day = `${date.day}\u00a0${monthsShort[date.month]}`;
  if (sameShopDay(date, today)) return 'Today, ' + day;
  if (sameShopDay(date, addShopDays(today, -1))) return 'Yesterday, ' + day;
  return `${day} ${date.year}`;
}

function DetailRow({
  icon,
  title,
  value,
  action,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  value: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      android_ripple={{ color: '#80808033' }}
      className='flex-row items-center gap-3 p-3.5'
    >
      <Tile>
        <Icon as={icon} size={21} className='text-body' />
      </Tile>
      <View className='flex-1 gap-0.5'>
        <Text variant='label'>{title}</Text>
        <Text variant='hint' numberOfLines={2}>
          {value}
        </Text>
      </View>
      <Text variant='link'>{action}</Text>
    </Pressable>
  );
}

function Owes({ customerId, mode }: { customerId: string; mode: BillMode }) {
  const details = api.useCustomerQuery(customerId);
  const { error, refetch } = details;
  useReloadOnReturn(refetch);
  // Nothing else asks again after a dropped reply, so keep trying until the dues load.
  useEffect(() => {
    if (!error) return;
    const timer = setInterval(refetch, 5000);
    return () => clearInterval(timer);
  }, [error, refetch]);
  if (error)
    return (
      <Text variant='hint' className='text-red'>
        Could not load what they owe. {error.message}
      </Text>
    );
  if (details.currentData && isCustomerDeleted(details.currentData))
    return (
      <Text variant='hint' className='text-red'>
        Customer deleted
      </Text>
    );
  const due = details.currentData?.stats.dueAmount;
  if (due === undefined)
    return <Text variant='hint'>Loading what they owe…</Text>;
  if (!due) return <Text variant='hint'>Owes nothing</Text>;
  return (
    <Text variant='hint' className='text-orange'>
      {mode.kind === 'edit'
        ? 'Owes ' + money(due) + ' in total'
        : 'Already owes ' + money(due)}
    </Text>
  );
}

function ItemLine({ line, onPress }: { line: Line; onPress: () => void }) {
  const newUsual = usualPriceChange(line);
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      android_ripple={{ color: '#80808033' }}
      className='gap-1 py-3.5'
    >
      <View className='flex-row items-start gap-3'>
        <View className='flex-1'>
          <LineName line={line} />
        </View>
        <Text variant='amount' className='shrink-0'>
          {money(lineAmount(line) / 100)}
        </Text>
      </View>
      {line.kind !== 'service' && (
        <Text variant='hint'>
          {rateText(line)}
          {newUsual && (
            <Text variant='hint' className='text-green'>
              {' · new usual\u00a0price'}
            </Text>
          )}
        </Text>
      )}
    </Pressable>
  );
}

export function CheckStep({
  draft,
  mode,
  onCustomer,
  onItems,
  onLine,
  leaving,
  finishRemove,
  onDetail,
  invoiceNumber,
}: {
  draft: Draft;
  mode: BillMode;
  invoiceNumber: string | null;
  onCustomer: () => void;
  onItems: () => void;
  onLine: (line: Line) => void;
  leaving: ReadonlySet<string>;
  finishRemove: (line: Line) => void;
  onDetail: (sheet: DetailSheet) => void;
}) {
  const customer = draft.customer;
  const paid = mode.kind === 'edit' ? Math.round(mode.customerPaid * 100) : 0;
  return (
    <View className='gap-3.5 px-5'>
      <Pressable
        accessibilityRole='button'
        onPress={onCustomer}
        className='border-border bg-card flex-row items-center gap-3 overflow-hidden rounded-[18px] border p-4'
      >
        {customer ? (
          // Change sits under the initials, so the name keeps the full width and is never cut.
          <>
            <View className='items-center gap-1 self-start'>
              <Initials name={customerTitle(customer)} />
              <Text variant='link'>Change</Text>
            </View>
            <View className='min-w-0 flex-1 gap-0.5'>
              <Text variant='label' textBreakStrategy='balanced'>
                {customerTitle(customer)}
              </Text>
              {!!customer.phone && (
                <Text variant='hint'>{formatPhone(customer.phone)}</Text>
              )}
              <Owes customerId={customer.id} mode={mode} />
            </View>
          </>
        ) : (
          <>
            <View className='flex-1'>
              <Text variant='label'>No customer yet</Text>
              <Text variant='hint'>Choose who this bill is for.</Text>
            </View>
            <Text variant='link'>Choose</Text>
          </>
        )}
      </Pressable>
      <Card className='px-4'>
        <View className='flex-row items-center justify-between gap-2 pt-2'>
          <Text variant='label'>Items</Text>
          <Pressable
            accessibilityRole='button'
            onPress={onItems}
            className='flex-row items-center gap-1 py-2.5'
          >
            <Icon as={Plus} size={18} className='text-blue' />
            <Text variant='link'>Add more</Text>
          </Pressable>
        </View>
        {draft.lines.map((line) => (
          <CollapsingRow
            key={line.key}
            leaving={leaving.has(line.key)}
            onGone={() => finishRemove(line)}
          >
            <Separator />
            <ItemLine line={line} onPress={() => onLine(line)} />
          </CollapsingRow>
        ))}
      </Card>
      <Card className='gap-2.5 p-4'>
        <View className='flex-row items-center justify-between gap-2'>
          <Text>Subtotal</Text>
          <Text>{money(billSubtotal(draft, mode) / 100)}</Text>
        </View>
        <Pressable
          accessibilityRole='button'
          onPress={() => onDetail('discount')}
          className='min-h-11 flex-row items-center justify-between gap-2'
        >
          <Text>Discount</Text>
          {draft.discount ? (
            <View className='flex-row items-center gap-2'>
              <Text className='text-green'>
                − {money(draft.discount / 100)}
              </Text>
              <Icon as={Pencil} size={17} className='text-blue' />
            </View>
          ) : (
            <Text variant='link'>Add</Text>
          )}
        </Pressable>
        <Separator />
        <View className='flex-row items-center justify-between gap-2'>
          <Text variant='heading' className='text-[19px] leading-7'>
            Total
          </Text>
          <RollingText
            value={money(billTotal(draft, mode) / 100)}
            variant='title'
            className='font-display text-[21px] tabular-nums leading-[31px]'
          />
        </View>
        {paid > 0 && (
          <>
            <View className='flex-row items-center justify-between gap-2'>
              <Text>Paid</Text>
              <Text>{money(paid / 100)}</Text>
            </View>
            <View className='flex-row items-center justify-between gap-2'>
              <Text variant='label' className='text-orange'>
                Balance due
              </Text>
              <Text variant='amount' className='text-orange'>
                {money(Math.max(billTotal(draft, mode) - paid, 0) / 100)}
              </Text>
            </View>
          </>
        )}
      </Card>
      <Card>
        <DetailRow
          icon={Truck}
          title='Vehicle number'
          value={draft.vehicleNumber || 'Not added'}
          action={draft.vehicleNumber ? 'Edit' : 'Add'}
          onPress={() => onDetail('vehicle')}
        />
        <Separator />
        <DetailRow
          icon={Calendar}
          title='Invoice date'
          value={dateLabel(draft.invoiceDate)}
          action='Change'
          onPress={() => onDetail('date')}
        />
        <Separator />
        <DetailRow
          icon={NotebookPen}
          title='Note'
          value={draft.notes || 'Optional, kept with the bill'}
          action={draft.notes ? 'Edit' : 'Add'}
          onPress={() => onDetail('note')}
        />
        <Separator />
        <DetailRow
          icon={Hash}
          title='Invoice number'
          value={invoiceNumber ? invoiceNumberText(invoiceNumber).shown : 'Not set'}
          action='Change'
          onPress={() => onDetail('number')}
        />
      </Card>
    </View>
  );
}
