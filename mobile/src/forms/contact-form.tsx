import { useState } from 'react';
import type { SupplierInput } from '@/data/types';
import { Field } from '@/ui/controls';

/** A customer or supplier: both keep a business name, a contact person and contact details. */
export type Contact = SupplierInput;

function toFields(contact?: Contact) {
  return {
    companyName: contact?.companyName ?? '',
    name: contact?.name ?? '',
    phone: toLocalPhone(contact?.contactDetails.phone ?? ''),
    email: contact?.contactDetails.email ?? '',
  };
}

export function toLocalPhone(phone: string) {
  return phone.replace(/[\s-]/g, '').replace(/^\+91/, '');
}

/** Editing keeps the saved address, which the form does not show. */
export function useContactForm(contact?: Contact) {
  const [fields, setFields] = useState(() => toFields(contact));
  const [submitted, setSubmitted] = useState(false);
  const phone = toLocalPhone(fields.phone);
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

  function submit(): Contact | null {
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return null;
    return {
      name: fields.name.trim(),
      companyName: fields.companyName.trim(),
      contactDetails: {
        phone,
        email: fields.email.trim() || null,
        address: contact?.contactDetails.address ?? null,
      },
    };
  }

  function reset() {
    setFields(toFields(contact));
    setSubmitted(false);
  }

  return { field, submit, reset };
}

export function ContactFields({
  form,
  businessHelp,
  phoneHelp,
}: {
  form: ReturnType<typeof useContactForm>;
  businessHelp?: string;
  phoneHelp?: string;
}) {
  return (
    <>
      <Field
        label='Business name'
        help={businessHelp}
        {...form.field('companyName')}
      />
      <Field label='Contact person' {...form.field('name')} />
      <Field
        label='Phone'
        keyboardType='phone-pad'
        prefix='+91'
        help={phoneHelp}
        {...form.field('phone')}
      />
      <Field
        label='Email (optional)'
        autoCapitalize='none'
        keyboardType='email-address'
        {...form.field('email')}
      />
    </>
  );
}
