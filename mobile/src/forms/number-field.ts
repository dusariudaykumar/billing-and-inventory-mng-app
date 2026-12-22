import { useEffect } from 'react';
import { z } from 'zod';
import type {
  FieldValues,
  Path,
  PathValue,
  UseFormReturn,
} from 'react-hook-form';
import { rupeesTyped, type NumberReading } from '@/numbers';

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
  useEffect(() => {
    const fields = watched.split('|') as Path<Values>[];
    const shown = new Map(
      fields.map((name) => [name, String(form.getValues(name) ?? '')])
    );
    // Setting the shown text reports again with the same text, which then needs no change.
    const subscription = form.watch((_values, { name }) => {
      if (!name || !shown.has(name)) return;
      const typed = String(form.getValues(name) ?? '');
      const next = rupeesTyped(typed, shown.get(name) ?? '');
      shown.set(name, next);
      // After this change has reached every field, or a field told later would show the ungrouped text.
      if (next !== typed) {
        queueMicrotask(() =>
          form.setValue(name, next as PathValue<Values, Path<Values>>, {
            shouldDirty: true,
          })
        );
      }
    });
    return () => subscription.unsubscribe();
  }, [form, watched]);
}
