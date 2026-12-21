import type { ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LucideIcon } from 'lucide-react-native';
import Box from 'lucide-react-native/icons/box';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import Trash2 from 'lucide-react-native/icons/trash-2';
import UserRound from 'lucide-react-native/icons/user-round';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import type { Invoice } from '@/data/types';
import { money, quantity, toPaise } from '@/format';
import { cn } from '@/lib/utils';
import { ErrorCard } from '@/ui/feedback';
import { Tile } from '@/ui/list';

function stockChange(bill: Invoice) {
  const lines = bill.items.filter((line) => !line.isCustomService);
  if (!lines.length) return null;
  const named = lines
    .slice(0, 2)
    .map((line) => line.name + ' +' + quantity(line.quantity))
    .join(', ');
  const more = lines.length - 2;
  return {
    title:
      lines.length === 1
        ? '1 item goes back to stock'
        : lines.length + ' items go back to stock',
    detail: more > 0 ? named + ', and ' + more + ' more' : named,
  };
}

function Change({
  icon,
  title,
  detail,
  danger,
}: {
  icon: LucideIcon;
  title: string;
  detail?: ReactNode;
  danger?: boolean;
}) {
  return (
    <View className='min-h-[60px] flex-row items-center gap-3 py-2'>
      <Tile className={cn('size-[38px]', danger && 'bg-rose')}>
        <Icon
          as={icon}
          size={18}
          className={danger ? 'text-red' : 'text-body'}
        />
      </Tile>
      <View className='flex-1 gap-0.5'>
        <Text
          variant='label'
          className={cn('text-[15px]', danger && 'text-red')}
        >
          {title}
        </Text>
        {!!detail && (
          <Text variant='hint' className='text-[13px] leading-[18px]'>
            {detail}
          </Text>
        )}
      </View>
    </View>
  );
}

function DuesChange({ bill }: { bill: Invoice }) {
  const customer = bill.customerId;
  const { currentData } = api.useUnpaidInvoicesQuery(customer?._id ?? '', {
    skip: !customer,
  });
  const totalDue = currentData?.invoices.reduce(
    (sum, invoice) => sum + toPaise(invoice.dueAmount),
    0
  );
  const willOwe =
    customer &&
    totalDue !== undefined &&
    (customer.companyName || customer.name) +
      ' will owe ' +
      money(Math.max(0, totalDue - toPaise(bill.dueAmount)) / 100);
  return (
    <Change
      icon={UserRound}
      title={'Dues go down by ' + money(bill.dueAmount)}
      detail={willOwe}
    />
  );
}

export function DeleteBillDialog({
  bill,
  open,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  bill: Invoice;
  open: boolean;
  busy: boolean;
  error?: { message?: string };
  onConfirm: () => void;
  onClose: () => void;
}) {
  const stock = stockChange(bill);
  const customer = bill.customerId;
  // The dialog is centred over the whole window, under the status and navigation bars.
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const maxHeight =
    window.height - 2 * Math.max(insets.top, insets.bottom) - 16;
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
    >
      <AlertDialogContent
        style={{ maxHeight }}
        className='bg-card w-full max-w-[480px] gap-0 rounded-[28px] p-5'
      >
        <View className='flex-row items-center gap-3.5'>
          <Tile className='bg-rose size-[52px] rounded-2xl'>
            <Icon as={Trash2} size={24} className='text-red' />
          </Tile>
          <View className='flex-1'>
            <AlertDialogTitle asChild>
              <Text variant='heading'>Delete bill #{bill.invoiceNumber}?</Text>
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <View className='flex-row'>
                {customer && (
                  <Text variant='hint' numberOfLines={1} className='shrink'>
                    {customer.companyName || customer.name}
                  </Text>
                )}
                <Text variant='hint' numberOfLines={1} className='shrink-0'>
                  {(customer ? ' · ' : '') + money(bill.totalAmount)}
                </Text>
              </View>
            </AlertDialogDescription>
          </View>
        </View>
        <ScrollView className='mt-5 shrink grow-0'>
          <Text variant='label' className='mb-1'>
            What will change
          </Text>
          {stock && (
            <Change icon={Box} title={stock.title} detail={stock.detail} />
          )}
          {bill.dueAmount > 0 && <DuesChange bill={bill} />}
          <Change
            icon={TriangleAlert}
            title='You cannot undo this'
            detail='Copies already sent on WhatsApp stay with them'
            danger
          />
          {error && (
            <View className='mt-3'>
              <ErrorCard error={error} retry={onConfirm} />
            </View>
          )}
        </ScrollView>
        <View className='mt-5 flex-row flex-wrap gap-3'>
          <Button
            variant='secondary'
            disabled={busy}
            onPress={onClose}
            className='grow'
          >
            <Text>Keep bill</Text>
          </Button>
          <Button
            variant='destructive'
            busy={busy}
            onPress={onConfirm}
            testID='confirm-delete-bill'
            className='grow'
          >
            <Icon as={Trash2} size={20} />
            <Text>Delete bill</Text>
          </Button>
        </View>
      </AlertDialogContent>
    </AlertDialog>
  );
}
