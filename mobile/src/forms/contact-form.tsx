import type { Control } from 'react-hook-form';
import { z } from 'zod';
import type { SupplierInput } from '@/data/types';
import { FormField } from '@/ui/form-field';

/** A customer or supplier: both keep a business name, a contact person and contact details. */
export type Contact = SupplierInput;

export const invalidEmail = 'Enter a valid email address.';

export function isEmailAddress(value: string) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
}

export const contactSchema = z.object({
  companyName: z.string().trim().min(1, 'Enter the business name.'),
  name: z.string().trim().min(1, 'Enter the contact person’s name.'),
  phone: z
    .string()
    .transform(toLocalPhone)
    .refine((value) => /^\d{10}$/.test(value), 'Enter a 10-digit phone number.'),
  email: z
    .string()
    .trim()
    .refine((value) => !value || isEmailAddress(value), invalidEmail),
});
export type ContactForm = z.input<typeof contactSchema>;
export type ContactValues = z.output<typeof contactSchema>;

export function toLocalPhone(phone: string) {
  return phone.replace(/[\s-]/g, '').replace(/^\+91/, '');
}

export function toContactForm(contact?: Contact): ContactForm {
  return {
    companyName: contact?.companyName ?? '',
    name: contact?.name ?? '',
    phone: toLocalPhone(contact?.contactDetails.phone ?? ''),
    email: contact?.contactDetails.email ?? '',
  };
}

/** Editing keeps the saved address, which the form does not show. */
export function toContact(values: ContactValues, saved?: Contact): Contact {
  return {
    name: values.name,
    companyName: values.companyName,
    contactDetails: {
      phone: values.phone,
      email: values.email || null,
      address: saved?.contactDetails.address ?? null,
    },
  };
}

export function ContactFields({
  control,
  businessHelp,
  phoneHelp,
}: {
  control: Control<ContactForm, unknown, ContactValues>;
  businessHelp?: string;
  phoneHelp?: string;
}) {
  return (
    <>
      <FormField
        control={control}
        name='companyName'
        label='Business name'
        help={businessHelp}
        // Shop and person names are rarely in the phone's dictionary; a red underline reads as an error.
        autoCorrect={false}
        spellCheck={false}
        sheet
      />
      <FormField
        control={control}
        name='name'
        label='Contact person'
        autoCorrect={false}
        spellCheck={false}
        sheet
      />
      <FormField
        control={control}
        name='phone'
        label='Phone'
        keyboardType='phone-pad'
        prefix='+91'
        help={phoneHelp}
        sheet
      />
      <FormField
        control={control}
        name='email'
        label='Email (optional)'
        autoCapitalize='none'
        keyboardType='email-address'
        sheet
      />
    </>
  );
}
