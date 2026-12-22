import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFormControl } from 'react-hook-form';
import { followGroupedRupees } from '../forms/grouped-rupees.ts';

function priceForm(price: string) {
  const { formControl: form } = createFormControl({
    defaultValues: { price },
  });
  form.register('price');
  // A form control outside React counts as mounted, and reports field names, only after its first reset.
  form.reset({ price });
  const stop = followGroupedRupees(form, ['price']);
  async function type(text: string) {
    form.setValue('price', text);
    await new Promise((settled) => setTimeout(settled));
    return form.getValues('price');
  }
  return { form, stop, type };
}

test('a keystroke that adds a third decimal keeps the text before it', async () => {
  const { type, stop } = priceForm('');
  assert.equal(await type('2600.55'), '2,600.55');
  assert.equal(await type('2,600.559'), '2,600.55');
  stop();
});

test('after the form is filled with another item, a third decimal keeps the new text', async () => {
  const { form, type, stop } = priceForm('2600.55');
  form.reset({ price: '500.25' });
  assert.equal(await type('500.255'), '500.25');
  stop();
});
