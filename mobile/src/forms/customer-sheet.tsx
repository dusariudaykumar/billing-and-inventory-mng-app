import { useEffect, useRef } from 'react';
import { Keyboard } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '@/data/api';
import type { Customer } from '@/data/types';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { ErrorCard } from '@/ui/feedback';
import { FormField } from '@/ui/form-field';
import { Sheet } from '@/ui/sheet';

const schema = z.object({
  companyName: z.string().trim().min(1, 'Enter the business name.'),
  name: z.string().trim().min(1, 'Enter the contact person’s name.'),
  phone: z
    .string()
    .transform((value) => value.replace(/[\s-]/g, '').replace(/^\+91/, ''))
    .refine((value) => /^\d{10}$/.test(value), 'Enter a 10-digit phone number.'),
  email: z
    .string()
    .trim()
    .refine(
      (value) => !value || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value),
      'Enter a valid email address.'
    ),
});
type CustomerForm = z.input<typeof schema>;
type SubmitValues = z.output<typeof schema>;

const empty: CustomerForm = { companyName: '', name: '', phone: '', email: '' };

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
  const form = useForm<CustomerForm, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: empty,
  });
  const [create, { isLoading, error, reset }] = api.useCreateCustomerMutation();

  async function submitValues(values: SubmitValues) {
    if (saving.current) return;
    saving.current = true;
    const result = await create({
      name: values.name,
      companyName: values.companyName,
      contactDetails: { phone: values.phone, email: values.email || null },
    });
    if (!result.data) {
      saving.current = false;
      return;
    }
    form.reset(empty);
    onSaved(result.data);
    onClose();
  }
  function save() {
    void form.handleSubmit(submitValues)();
  }

  return (
    <Sheet
      open={open}
      title='New customer'
      busy={isLoading}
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
      <FormField
        control={form.control}
        name='companyName'
        label='Business name'
        help='Printed on the invoice after "M/s."'
        sheet
      />
      <FormField
        control={form.control}
        name='name'
        label='Contact person'
        sheet
      />
      <FormField
        control={form.control}
        name='phone'
        label='Phone'
        keyboardType='phone-pad'
        prefix='+91'
        help='Invoices and reminders go to this number on WhatsApp.'
        sheet
      />
      <FormField
        control={form.control}
        name='email'
        label='Email (optional)'
        autoCapitalize='none'
        keyboardType='email-address'
        sheet
      />
      {error && <ErrorCard error={error} retry={save} />}
    </Sheet>
  );
}
