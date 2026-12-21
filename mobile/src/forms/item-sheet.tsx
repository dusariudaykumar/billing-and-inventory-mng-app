import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { isKg, money, unitLabel } from '@/format';
import { groupIndian, readPrice, readQuantity, rupeesText } from '@/numbers';
import { api } from '@/data/api';
import type { Item } from '@/data/types';
import { isPieces } from '@/stock/quantity';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ErrorCard } from '@/ui/feedback';
import { FormField } from '@/ui/form-field';
import { wrappingField } from './contact-form';
import { numberField } from './number-field';
import { Sheet } from '@/ui/sheet';

const readItemPrice = (text: string) => readPrice(text, { aboveZero: true });
const price = numberField(readItemPrice);
const readStock = (text: string, units: string) =>
  readQuantity(text, { pieces: isPieces(units), aboveZero: false });

const schema = z
  .object({
    name: z.string().trim().min(1, 'Enter an item name.'),
    sellingPrice: price,
    purchasePrice: price,
    units: z.string(),
    quantity: z.string(),
  })
  .superRefine(({ quantity, units }, context) => {
    const { error } = quantity.trim()
      ? readStock(quantity, units)
      : { error: undefined };
    if (error) {
      context.addIssue({ code: 'custom', path: ['quantity'], message: error });
    }
  });
// The server's code for a second item with the same name; its message belongs under Item name.
const itemNameTaken = 'ITEM_NAME_TAKEN';

type ItemForm = z.input<typeof schema>;
type SubmitValues = z.output<typeof schema>;

const empty: ItemForm = {
  name: '',
  sellingPrice: '',
  purchasePrice: '',
  units: 'Piece',
  quantity: '',
};

// An old item sold by "L" or "can" keeps its unit as a third choice.
function unitOption(units: string) {
  if (isKg(units)) return 'KG';
  return isPieces(units) ? 'Piece' : units;
}

function valuesOf(item: Item): ItemForm {
  return {
    name: item.name,
    sellingPrice: groupIndian(rupeesText(Math.round(item.sellingPrice * 100))),
    purchasePrice: groupIndian(
      rupeesText(Math.round(item.purchasePrice * 100)),
    ),
    units: unitOption(item.units),
    quantity: '',
  };
}

export function ItemSheet({
  open,
  onClose,
  onSaved,
  saveLabel = 'Save item',
  note,
  item,
  loadError,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (item: Item) => void;
  saveLabel?: string;
  note?: string;
  item?: Item;
  loadError?: ReactNode;
}) {
  const saving = useRef(false);
  useEffect(() => {
    if (!open) saving.current = false;
  }, [open]);
  const form = useForm<ItemForm>({
    resolver: zodResolver(schema),
    defaultValues: item ? valuesOf(item) : empty,
    // Focus would open the keyboard on a field under the sheet header; the red fields show what to fix.
    shouldFocusError: false,
  });
  const [create, creating] = api.useCreateItemMutation();
  const [update, updating] = api.useUpdateItemMutation();
  const { isLoading, error, reset } = item ? updating : creating;
  const [filledFrom, setFilledFrom] = useState(item);
  // The updatedAt of a save the server refused because another device changed the item first.
  const [conflictFrom, setConflictFrom] = useState<string>();
  const reloaded =
    conflictFrom && item && item.updatedAt !== conflictFrom ? item : undefined;
  // The version the form shows; a save sends its updatedAt.
  const loaded = reloaded ?? filledFrom;
  useEffect(() => {
    if (reloaded) form.reset(valuesOf(reloaded));
  }, [reloaded, form]);
  const [sellingPrice, purchasePrice, units] = useWatch({
    control: form.control,
    name: ['sellingPrice', 'purchasePrice', 'units'],
  });
  // Typed rupees show Indian grouping as they are typed; the number readers ignore the commas.
  useEffect(() => {
    for (const [name, text] of [
      ['sellingPrice', sellingPrice],
      ['purchasePrice', purchasePrice],
    ] as const) {
      const grouped = groupIndian(text);
      if (grouped !== text) form.setValue(name, grouped, { shouldDirty: true });
    }
  }, [form, sellingPrice, purchasePrice]);
  const unitChoices = ['Piece', 'KG'];
  if (loaded && !unitChoices.includes(unitOption(loaded.units))) {
    unitChoices.push(loaded.units);
  }
  const selling = readItemPrice(sellingPrice).value;
  const buying = readItemPrice(purchasePrice).value;
  const pricesValid = selling !== undefined && buying !== undefined;
  const profit = pricesValid ? selling - buying : 0;

  async function submitValues(values: SubmitValues) {
    if (saving.current) return;
    saving.current = true;
    setFilledFrom(loaded);
    setConflictFrom(undefined);
    const details = {
      name: values.name.trim(),
      sellingPrice: readItemPrice(values.sellingPrice).value! / 100,
      purchasePrice: readItemPrice(values.purchasePrice).value! / 100,
    };
    const result = loaded
      ? await update({
          id: loaded._id,
          updatedAt: loaded.updatedAt,
          ...details,
          ...(values.units !== unitOption(loaded.units) && {
            units: values.units,
          }),
        })
      : await create({
          ...details,
          units: values.units,
          quantity: values.quantity.trim()
            ? readStock(values.quantity, values.units).value!
            : 0,
        });
    if (!result.data) {
      if (loaded && 'status' in result.error && result.error.status === 409) {
        setConflictFrom(loaded.updatedAt);
      }
      if (result.error.code === itemNameTaken) {
        form.setError('name', {
          type: 'server',
          message: result.error.message,
        });
      }
      saving.current = false;
      return;
    }
    if (!loaded) form.reset(empty);
    onSaved(result.data);
    onClose();
  }
  function save() {
    void form.handleSubmit(submitValues)();
  }

  return (
    <Sheet
      open={open}
      title={item ? 'Edit item' : 'New item'}
      busy={isLoading}
      hasChanges={form.formState.isDirty}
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
        // The Stock tab keeps this sheet mounted; the next New item starts empty.
        if (!item) form.reset(empty);
        onClose();
      }}
    >
      {note && (
        <Text variant='hint' className='-mt-3'>
          {note}
        </Text>
      )}
      {loadError}
      {error && error.code !== itemNameTaken && (
        <ErrorCard error={error} retry={save} />
      )}
      <FormField
        control={form.control}
        name='name'
        label='Item name'
        {...wrappingField}
        sheet
      />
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
          {isPieces(units) ? 'piece' : unitLabel(units)} (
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
          if (value) {
            form.setValue('units', value, { shouldDirty: true });
            if (form.formState.isSubmitted) void form.trigger('quantity');
          }
        }}
        className='gap-1.5'
      >
        {unitChoices.map((option) => (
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
      {item ? (
        <Text variant='hint'>Old bills keep their names and prices.</Text>
      ) : (
        <FormField
          control={form.control}
          name='quantity'
          label={units === 'KG' ? 'KG in stock now' : 'Pieces in stock now'}
          placeholder='0'
          keyboardType={units === 'KG' ? 'decimal-pad' : 'number-pad'}
          sheet
        />
      )}
    </Sheet>
  );
}
