import { useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { api } from '@/data/api';
import type { Customer } from '@/data/types';
import { Button, Field } from '@/ui/controls';
import { ErrorCard } from '@/ui/feedback';
import { Sheet } from '@/ui/sheet';

const initial = { companyName: '', name: '', phone: '', email: '' };

export function CustomerSheet({
  open,
  onClose,
  onSaved,
  saveLabel = 'Save customer',
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (customer: Customer) => void;
  saveLabel?: string;
}) {
  const saving = useRef(false);
  useEffect(() => {
    if (!open) saving.current = false;
  }, [open]);
  const [fields, setFields] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [create, { isLoading, error, reset }] = api.useCreateCustomerMutation();
  const phone = fields.phone.replace(/[\s-]/g, '').replace(/^\+91/, '');
  const errors = {
    companyName: fields.companyName.trim() ? '' : 'Enter the business name.',
    name: fields.name.trim() ? '' : 'Enter the contact person’s name.',
    phone: /^\d{10}$/.test(phone) ? '' : 'Enter a 10-digit phone number.',
    email:
      !fields.email.trim() ||
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(fields.email.trim())
        ? ''
        : 'Enter a valid email address.',
  };

  function field(key: keyof typeof fields) {
    return {
      sheet: true,
      value: fields[key],
      error: submitted ? errors[key] : undefined,
      onChangeText: (value: string) =>
        setFields((previous) => ({ ...previous, [key]: value })),
    };
  }

  async function save() {
    Keyboard.dismiss();
    setSubmitted(true);
    if (saving.current || Object.values(errors).some(Boolean)) return;
    saving.current = true;
    const result = await create({
      name: fields.name.trim(),
      companyName: fields.companyName.trim(),
      contactDetails: { phone, email: fields.email.trim() || null },
    });
    if (!result.data) {
      saving.current = false;
      return;
    }
    setFields(initial);
    setSubmitted(false);
    onSaved(result.data);
    onClose();
  }

  return (
    <Sheet
      open={open}
      title='New customer'
      busy={isLoading}
      footer={<Button label={saveLabel} onPress={save} busy={isLoading} />}
      onClose={() => {
        reset();
        onClose();
      }}
    >
      <Field
        label='Business name'
        help='Printed on the invoice after "M/s."'
        {...field('companyName')}
      />
      <Field label='Contact person' {...field('name')} />
      <Field
        label='Phone'
        keyboardType='phone-pad'
        prefix='+91'
        help='Invoices and reminders go to this number on WhatsApp.'
        {...field('phone')}
      />
      <Field
        label='Email (optional)'
        autoCapitalize='none'
        keyboardType='email-address'
        {...field('email')}
      />
      {error && <ErrorCard error={error} retry={save} />}
    </Sheet>
  );
}
