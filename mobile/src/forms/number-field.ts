import { z } from 'zod';
import type { NumberReading } from '@/numbers';

/** A text field whose refusal reason comes from the shared number rule. */
export function numberField(read: (text: string) => NumberReading) {
  return z.string().superRefine((value, context) => {
    const { error } = read(value);
    if (error) context.addIssue({ code: 'custom', message: error });
  });
}
