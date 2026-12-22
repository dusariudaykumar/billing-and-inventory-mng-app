import type {
  FieldValues,
  Path,
  PathValue,
  UseFormReturn,
} from 'react-hook-form';
import { rupeesTyped } from '../numbers.ts';

type RupeeForm<Values extends FieldValues> = Pick<
  UseFormReturn<Values>,
  'watch' | 'getValues' | 'setValue'
>;

/** Groups the named rupee fields as they are typed and refuses a third decimal; returns the unsubscribe. */
export function followGroupedRupees<Values extends FieldValues>(
  form: RupeeForm<Values>,
  fields: Path<Values>[]
) {
  const shownText = (name: Path<Values>) => String(form.getValues(name) ?? '');
  const shown = new Map(fields.map((name) => [name, shownText(name)]));
  // Setting the shown text reports again with the same text, which then needs no change.
  const subscription = form.watch((_values, { name }) => {
    // A reset or a fill of the whole form reports no field name, and every field may show new text.
    if (!name) {
      for (const field of fields) shown.set(field, shownText(field));
      return;
    }
    if (!shown.has(name)) return;
    const typed = shownText(name);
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
}
