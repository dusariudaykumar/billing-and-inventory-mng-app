import { Alert, Keyboard } from 'react-native';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { api } from '@/data/api';
import type { Supplier } from '@/data/types';
import { ContactFields, useContactForm } from '@/forms/contact-form';
import { Button } from '@/ui/controls';
import { ErrorCard, useSnackbar } from '@/ui/feedback';
import { Sheet } from '@/ui/sheet';

/** Adds a supplier, or edits and deletes the one given. Mount it again for each supplier. */
export function SupplierSheet({
  supplier,
  onClose,
}: {
  supplier?: Supplier;
  onClose: () => void;
}) {
  const notify = useSnackbar();
  const form = useContactForm(supplier);
  const [create, created] = api.useCreateSupplierMutation();
  const [update, updated] = api.useUpdateSupplierMutation();
  const [remove, removed] = api.useDeleteSupplierMutation();
  const saving = supplier ? updated : created;
  const busy = saving.isLoading || removed.isLoading;
  const error = saving.error ?? removed.error;

  async function save() {
    Keyboard.dismiss();
    const input = form.submit();
    if (busy || !input) return;
    const result = supplier
      ? await update({ id: supplier._id, ...input })
      : await create(input);
    if (result.data) {
      notify({ message: input.companyName + ' saved.' });
      onClose();
    }
  }

  async function confirmDelete() {
    if (!supplier || busy) return;
    const result = await remove(supplier._id);
    if (!result.error) {
      notify({ message: supplier.companyName + ' deleted.' });
      onClose();
    }
  }

  function askDelete() {
    if (!supplier) return;
    Alert.alert(
      'Delete ' + supplier.companyName + '?',
      'They leave the Suppliers list. You cannot undo this.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: confirmDelete },
      ]
    );
  }

  return (
    <Sheet
      open
      title={supplier ? 'Edit supplier' : 'New supplier'}
      busy={busy}
      onClose={onClose}
    >
      <ContactFields form={form} />
      {error && (
        <ErrorCard error={error} retry={removed.error ? confirmDelete : save} />
      )}
      <Button
        label='Save supplier'
        onPress={save}
        busy={saving.isLoading}
        disabled={busy}
        style={{ marginTop: 'auto' }}
      />
      {supplier && (
        <Button
          label='Delete supplier'
          icon={Trash2}
          variant='danger'
          onPress={askDelete}
          busy={removed.isLoading}
          disabled={busy}
        />
      )}
    </Sheet>
  );
}
