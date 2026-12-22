import { useEffect, useRef } from 'react';
import { Keyboard } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { api } from '@/data/api';
import type { Customer } from '@/data/types';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { ErrorCard } from '@/ui/feedback';
import { Sheet } from '@/ui/sheet';
import {
  ContactFields,
  contactSchema,
  toContact,
  toContactForm,
  type Contact,
  type ContactForm,
  type ContactValues,
} from './contact-form';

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
  const saving = useRef(false);
  useEffect(() => {
    if (!open) saving.current = false;
  }, [open]);
  const form = useForm<ContactForm, unknown, ContactValues>({
    resolver: zodResolver(contactSchema),
    // Focus would open the keyboard on a field under the sheet header; the red fields show what to fix.
    shouldFocusError: false,
    defaultValues: toContactForm(customer),
  });
  const [create, created] = api.useCreateCustomerMutation();
  const [update, updated] = api.useUpdateCustomerMutation();
  const { isLoading, error, reset } = customer ? updated : created;

  async function submitValues(values: ContactValues) {
    if (saving.current) return;
    saving.current = true;
    const input = toContact(values, customer);
    const result = customer
      ? await update({ id: customer._id, ...input })
      : await create(input);
    if (!result.data) {
      saving.current = false;
      return;
    }
    form.reset(toContactForm(customer && input));
    onSaved(result.data);
    onClose();
  }
  function save() {
    void form.handleSubmit(submitValues)();
  }

  return (
    <Sheet
      open={open}
      title={customer ? 'Edit customer' : 'New customer'}
      busy={isLoading}
      hasChanges={form.formState.isDirty}
      footer={
        <Button
          busy={isLoading}
          onPress={() => {
            Keyboard.dismiss();
            save();
          }}
        >
          <Text>{saveLabel}</Text>
        </Button>
      }
      onClose={() => {
        reset();
        onClose();
      }}
    >
      <ContactFields
        control={form.control}
        businessHelp='Printed on the invoice after "M/s."'
        phoneHelp='Invoices and reminders go to this number on WhatsApp.'
      />
      {error && <ErrorCard error={error} retry={save} />}
    </Sheet>
  );
}
