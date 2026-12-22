import { useEffect } from 'react';
import { z } from 'zod';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import type { NumberReading } from '@/numbers';
import { followGroupedRupees } from './grouped-rupees';

/** A text field whose refusal reason comes from the shared number rule. */
export function numberField(read: (text: string) => NumberReading) {
  return z.string().superRefine((value, context) => {
    const { error } = read(value);
    if (error) context.addIssue({ code: 'custom', message: error });
  });
}

// Grouping and the two-decimal limit run inside the change itself: grouped one render later, a fast typist's
// next digits were overwritten and lost.
export function useGroupedRupees<Values extends FieldValues>(
  form: UseFormReturn<Values>,
  names: Path<Values>[]
) {
  const watched = names.join('|');
  useEffect(
    () => followGroupedRupees(form, watched.split('|') as Path<Values>[]),
    [form, watched]
  );
}
