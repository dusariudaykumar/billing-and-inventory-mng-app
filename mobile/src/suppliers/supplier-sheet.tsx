import { useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import type { Supplier } from '@/data/types';
import {
  ContactFields,
  contactSchema,
  toContact,
  toContactForm,
  type ContactForm,
  type ContactValues,
} from '@/forms/contact-form';
import { ConfirmDialog } from '@/ui/confirm-dialog';
import { ErrorCard } from '@/ui/feedback';
import { Sheet } from '@/ui/sheet';

// The Sheet's own portal host: a dialog there shows above the sheet, and Cancel returns to it.
const sheetPortalHost = 'sheet';

/** Adds a supplier, or edits the one given. Mount it again for each supplier. */
export function SupplierSheet({
  supplier,
  onSaved,
  onDelete,
  onClose,
}: {
  supplier?: Supplier;
  onSaved: () => void;
  onDelete: (supplier: Supplier) => void;
  onClose: () => void;
}) {
  const saving = useRef(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const form = useForm<ContactForm, unknown, ContactValues>({
    resolver: zodResolver(contactSchema),
    // Focus would open the keyboard on a field under the sheet header; the red fields show what to fix.
    shouldFocusError: false,
    defaultValues: toContactForm(supplier),
  });
  const [create, created] = api.useCreateSupplierMutation();
  const [update, updated] = api.useUpdateSupplierMutation();
  const { isLoading, error } = supplier ? updated : created;

  async function submitValues(values: ContactValues) {
    if (saving.current) return;
    saving.current = true;
    const input = toContact(values, supplier);
    const result = supplier
      ? await update({ id: supplier._id, ...input })
      : await create(input);
    if (!result.data) {
      saving.current = false;
      return;
    }
    onSaved();
    onClose();
  }
  function save() {
    void form.handleSubmit(submitValues)();
  }

  return (
    <Sheet
      open
      title={supplier ? 'Edit supplier' : 'New supplier'}
      busy={isLoading}
      hasChanges={form.formState.isDirty}
      onClose={onClose}
      footer={
        <Button
          busy={isLoading}
          onPress={() => {
            Keyboard.dismiss();
            save();
          }}
        >
          <Text>Save supplier</Text>
        </Button>
      }
    >
      <ContactFields control={form.control} />
      {error && <ErrorCard error={error} retry={save} />}
      {supplier && (
        <Button
          variant='destructive'
          // Room below the last action so the fixed Save footer never covers it.
          className='mt-2 mb-3'
          disabled={isLoading}
          onPress={() => setConfirmingDelete(true)}
        >
          <Icon as={Trash2} className='text-destructive' />
          <Text>Delete supplier</Text>
        </Button>
      )}
      {supplier && (
        <ConfirmDialog
          open={confirmingDelete}
          title='Delete supplier?'
          body='This supplier leaves the Suppliers list. You cannot undo this.'
          action='Delete'
          destructive
          testID='confirm-delete-supplier'
          portalHost={sheetPortalHost}
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={() => {
            setConfirmingDelete(false);
            onDelete(supplier);
          }}
        />
      )}
    </Sheet>
  );
}
