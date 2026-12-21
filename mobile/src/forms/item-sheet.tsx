import { useEffect, useRef } from 'react';
import { Keyboard, View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { money, toPaise } from '@/format';
import { api } from '@/data/api';
import type { Item } from '@/data/types';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ErrorCard } from '@/ui/feedback';
import { FormField } from '@/ui/form-field';
import { Sheet } from '@/ui/sheet';

const price = z
  .string()
  .trim()
  .refine(
    (value) =>
      /^\d+(\.\d{1,2})?$/.test(value) &&
      Number(value) > 0 &&
      Number.isSafeInteger(toPaise(Number(value))),
    'Enter a price above zero with up to two decimal places.'
  );

const quantityRules = {
  Piece: {
    pattern: /^\d+$/,
    message: 'Enter a whole number of pieces.',
  },
  KG: {
    pattern: /^\d+(\.\d{1,3})?$/,
    message: 'Enter a quantity with up to three decimal places.',
  },
};

const schema = z
  .object({
    name: z.string().trim().min(1, 'Enter an item name.'),
    sellingPrice: price,
    purchasePrice: price,
    units: z.enum(['Piece', 'KG']),
    quantity: z.string().trim(),
  })
  .superRefine(({ quantity, units }, context) => {
    const rule = quantityRules[units];
    if (
      quantity &&
      (!rule.pattern.test(quantity) ||
        Number(quantity) > Number.MAX_SAFE_INTEGER)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['quantity'],
        message: rule.message,
      });
    }
  });
type ItemForm = z.input<typeof schema>;
type SubmitValues = z.output<typeof schema>;

const empty: ItemForm = {
  name: '',
  sellingPrice: '',
  purchasePrice: '',
  units: 'Piece',
  quantity: '',
};

export function ItemSheet({
  open,
  onClose,
  onSaved,
  saveLabel = 'Save item',
  note,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (item: Item) => void;
  saveLabel?: string;
  note?: string;
}) {
  const saving = useRef(false);
  useEffect(() => {
    if (!open) saving.current = false;
  }, [open]);
  const form = useForm<ItemForm>({
    resolver: zodResolver(schema),
    defaultValues: empty,
  });
  const [create, { isLoading, error, reset }] = api.useCreateItemMutation();
  const [sellingPrice, purchasePrice, units] = useWatch({
    control: form.control,
    name: ['sellingPrice', 'purchasePrice', 'units'],
  });
  const pricesValid =
    price.safeParse(sellingPrice).success &&
    price.safeParse(purchasePrice).success;
  const selling = toPaise(Number(sellingPrice));
  const profit = selling - toPaise(Number(purchasePrice));

  async function submitValues(values: SubmitValues) {
    if (saving.current) return;
    saving.current = true;
    const result = await create({
      name: values.name.trim(),
      units: values.units,
      quantity: Number(values.quantity || 0),
      sellingPrice: Number(values.sellingPrice),
      purchasePrice: Number(values.purchasePrice),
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
      title='New item'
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
      {note && <Text variant='hint' className='-mt-3'>{note}</Text>}
      <FormField control={form.control} name='name' label='Item name' sheet />
      <View className='flex-row items-start gap-3'>
        <View className='flex-1'>
          <FormField
            control={form.control}
            name='sellingPrice'
            label='Selling price'
            prefix='₹'
            keyboardType='decimal-pad'
            sheet
          />
        </View>
        <View className='flex-1'>
          <FormField
            control={form.control}
            name='purchasePrice'
            label='Buying price'
            prefix='₹'
            keyboardType='decimal-pad'
            sheet
          />
        </View>
      </View>
      {pricesValid ? (
        <Text
          variant='hint'
          className={profit < 0 ? 'text-destructive' : 'text-green'}
        >
          Profit {money(profit / 100)} per{' '}
          {units === 'KG' ? 'KG' : 'piece'} (
          {Math.round((profit * 100) / selling)}%)
        </Text>
      ) : (
        <Text variant='hint'>Buying price is not printed on bills.</Text>
      )}
      <Label className='text-foreground text-base'>Sold by</Label>
      <ToggleGroup
        type='single'
        variant='outline'
        value={units}
        onValueChange={(value) => {
          if (value === 'Piece' || value === 'KG') {
            form.setValue('units', value);
            if (form.formState.isSubmitted) void form.trigger('quantity');
          }
        }}
        className='gap-1.5'
      >
        {(['Piece', 'KG'] as const).map((option) => (
          <ToggleGroupItem
            key={option}
            value={option}
            accessibilityLabel={option}
            className='flex-1 rounded-xl border'
          >
            <Text>{option}</Text>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <FormField
        control={form.control}
        name='quantity'
        label={units === 'KG' ? 'KG in stock now' : 'Pieces in stock now'}
        placeholder='0'
        keyboardType={units === 'KG' ? 'decimal-pad' : 'number-pad'}
        sheet
      />
      {error && <ErrorCard error={error} retry={save} />}
    </Sheet>
  );
}
