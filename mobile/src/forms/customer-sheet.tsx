import { Keyboard } from 'react-native';
import { api } from '@/data/api';
import type { Customer } from '@/data/types';
import { Button } from '@/ui/controls';
import { ErrorCard } from '@/ui/feedback';
import { Sheet } from '@/ui/sheet';
import { ContactFields, useContactForm, type Contact } from './contact-form';

export function CustomerSheet({
  open,
  onClose,
  onSaved,
  saveLabel = 'Save customer',
  customer,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (customer: Customer) => void;
  saveLabel?: string;
  /** Edits this customer instead of adding a new one. */
  customer?: Contact & { _id: string };
}) {
  const form = useContactForm(customer);
  const [create, created] = api.useCreateCustomerMutation();
  const [update, updated] = api.useUpdateCustomerMutation();
  const { isLoading, error, reset } = customer ? updated : created;

  async function save() {
    Keyboard.dismiss();
    const input = form.submit();
    if (isLoading || !input) return;
    const result = customer
      ? await update({ id: customer._id, ...input })
      : await create(input);
    if (result.data) {
      form.reset();
      onSaved(result.data);
      onClose();
    }
  }

  return (
    <Sheet
      open={open}
      title={customer ? 'Edit customer' : 'New customer'}
      busy={isLoading}
      onClose={() => {
        reset();
        onClose();
      }}
    >
      <ContactFields
        form={form}
        businessHelp='Printed on the invoice after "M/s."'
        phoneHelp='Invoices and reminders go to this number on WhatsApp.'
      />
      {error && <ErrorCard error={error} retry={save} />}
      <Button
        label={saveLabel}
        onPress={save}
        busy={isLoading}
        style={{ marginTop: 'auto' }}
      />
    </Sheet>
  );
}
