import { useEffect } from 'react';
import { z } from 'zod';
import type {
  FieldValues,
  Path,
  PathValue,
  UseFormReturn,
} from 'react-hook-form';
import { groupIndian, type NumberReading } from '@/numbers';

/** A text field whose refusal reason comes from the shared number rule. */
export function numberField(read: (text: string) => NumberReading) {
  return z.string().superRefine((value, context) => {
    const { error } = read(value);
    if (error) context.addIssue({ code: 'custom', message: error });
  });
}

/**
 * Typed rupees show Indian grouping as they are typed. The grouping runs inside the change itself:
 * grouped one render later, a fast typist's next digits were overwritten and lost.
 */
export function useGroupedRupees<Values extends FieldValues>(
  form: UseFormReturn<Values>,
  names: Path<Values>[]
) {
  const watched = names.join('|');
  useEffect(() => {
    const fields: string[] = watched.split('|');
    const subscription = form.watch((_values, { name, type }) => {
      if (type !== 'change' || !name || !fields.includes(name)) return;
      const typed = String(form.getValues(name) ?? '');
      const grouped = groupIndian(typed);
      if (grouped !== typed) {
        form.setValue(name, grouped as PathValue<Values, Path<Values>>, {
          shouldDirty: true,
        });
      }
    });
    return () => subscription.unsubscribe();
  }, [form, watched]);
}
