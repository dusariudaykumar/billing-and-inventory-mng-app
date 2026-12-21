import { Badge } from '@/components/ui/badge';
import type { InvoiceStatus } from '@/data/types';
import { cn } from '@/lib/utils';
import { PaymentStatus } from '@/ui/payment-status';

const badges = {
  Paid: { variant: 'success', className: '', text: '' },
  'Partially Paid': { variant: 'default', className: 'bg-peach', text: '' },
  Unpaid: { variant: 'destructive', className: '', text: 'text-red' },
} as const;

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  const { variant, className, text } = badges[status];
  return (
    <Badge variant={variant} className={cn('py-[3px]', className)}>
      <PaymentStatus
        status={status}
        className={cn('font-label leading-[18px]', text)}
      />
    </Badge>
  );
}
