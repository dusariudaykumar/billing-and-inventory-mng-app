import type { InvoiceStatus } from '@/data/types';
import { Text } from '@/components/ui/text';
import { statusLabel } from '@/format';
import { cn } from '@/lib/utils';

export function PaymentStatus({
  status,
  className,
}: {
  status: InvoiceStatus;
  className?: string;
}) {
  return (
    <Text
      variant='hint'
      numberOfLines={1}
      className={cn(status === 'Paid' ? 'text-green' : 'text-orange', className)}
    >
      {statusLabel[status]}
    </Text>
  );
}
