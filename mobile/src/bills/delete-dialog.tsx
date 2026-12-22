import type { Invoice } from '@/data/types';
import { invoiceNumberText } from '@/format';
import { ConfirmDialog } from '@/ui/confirm-dialog';
import { ErrorCard } from '@/ui/feedback';
import { deleteBillBody } from './delete-words';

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
  return (
    <ConfirmDialog
      open={open}
      title={'Delete bill ' + invoiceNumberText(bill.invoiceNumber).shown + '?'}
      body={deleteBillBody(bill)}
      action='Delete'
      destructive
      busy={busy}
      testID='confirm-delete-bill'
      onConfirm={onConfirm}
      onCancel={onClose}
    >
      {error && <ErrorCard error={error} retry={onConfirm} />}
    </ConfirmDialog>
  );
}
