import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import type { InvoiceStatus } from '@/data/types';
import { money } from '@/format';
import { cn } from '@/lib/utils';
import { PaymentStatus } from '@/ui/payment-status';

const badges = {
  Paid: { variant: 'success', className: '', text: '' },
  'Partially Paid': { variant: 'default', className: 'bg-peach', text: '' },
  Unpaid: { variant: 'destructive', className: '', text: 'text-red' },
} as const;

export function StatusBadge({
  status,
  due,
}: {
  status: InvoiceStatus;
  due?: number;
}) {
  const { variant, className, text } = badges[status];
  return (
    <Badge variant={variant} className={cn('self-auto py-[3px]', className)}>
      {status === 'Partially Paid' && due !== undefined ? (
        <Text
          variant='hint'
          numberOfLines={1}
          className='font-label text-orange'
        >
          {money(due) + '\u00A0due'}
        </Text>
      ) : (
        <PaymentStatus status={status} className={cn('font-label', text)} />
      )}
    </Badge>
  );
}
