import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, Text, View } from 'react-native';
import { money, toPaise } from '@/format';
import { api, conflict } from '@/data/api';
import type { Item } from '@/data/types';
import { Button, Field } from '@/ui/controls';
import { ErrorCard } from '@/ui/feedback';
import { Sheet } from '@/ui/sheet';
import { color, ui } from '@/ui/theme';

const initial = {
  name: '',
  sellingPrice: '',
  purchasePrice: '',
  units: 'Piece',
  quantity: '',
};
const editDrafts = new WeakMap<Item, typeof initial>();

function fieldsFor(item: Item) {
  return {
    name: item.name,
    sellingPrice: String(item.sellingPrice),
    purchasePrice: String(item.purchasePrice),
    units: item.units,
    quantity: '',
  };
}

function priceError(value: string) {
  if (
    !/^\d+(\.\d{1,2})?$/.test(value) ||
    Number(value) <= 0 ||
    !Number.isSafeInteger(Math.round(Number(value) * 100))
  ) {
    return 'Enter a price above zero with up to two decimal places.';
  }
}

export function ItemSheet({
  open,
  onClose,
  onSaved,
  saveLabel = 'Save item',
  item,
  loadError,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (item: Item) => void;
  saveLabel?: string;
  item?: Item;
  loadError?: React.ReactNode;
}) {
  const saving = useRef(false);
  useEffect(() => {
    if (!open) saving.current = false;
  }, [open]);
  const [fields, setFields] = useState(() =>
    item ? editDrafts.get(item) ?? fieldsFor(item) : initial
  );
  const [loaded, setLoaded] = useState(item);
  const [reloaded, setReloaded] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [create, creating] = api.useCreateItemMutation();
  const [update, updating] = api.useUpdateItemMutation();
  const { isLoading, error, reset } = item ? updating : creating;
  const stale = error?.message === conflict;
  useEffect(() => {
    if (item && stale && loaded?.updatedAt !== item.updatedAt) {
      setFields(fieldsFor(item));
      setLoaded(item);
      setReloaded(true);
      reset();
      setSubmitted(false);
    }
  }, [item, stale, loaded, reset]);
  const errors = {
    name: fields.name.trim() ? '' : 'Enter an item name.',
    sellingPrice: priceError(fields.sellingPrice),
    purchasePrice: priceError(fields.purchasePrice),
    quantity:
      !fields.quantity ||
      (/^\d+(\.\d+)?$/.test(fields.quantity) &&
        Number(fields.quantity) <= Number.MAX_SAFE_INTEGER)
        ? ''
        : 'Enter zero or a positive quantity.',
  };

  const price = toPaise(Number(fields.sellingPrice));
  const profit = price - toPaise(Number(fields.purchasePrice));
  function field(key: keyof typeof errors) {
    return {
      sheet: true,
      value: fields[key],
      error: submitted ? errors[key] : undefined,
      onChangeText: (value: string) =>
        setFields((previous) => ({ ...previous, [key]: value })),
    };
  }

  async function save() {
    Keyboard.dismiss();
    setSubmitted(true);
    if (saving.current || Object.values(errors).some(Boolean)) return;
    saving.current = true;
    setReloaded(false);
    const details = {
      name: fields.name.trim(),
      units: fields.units,
      sellingPrice: Number(fields.sellingPrice),
      purchasePrice: Number(fields.purchasePrice),
    };
    const result = loaded
      ? await update({
          id: loaded._id,
          updatedAt: loaded.updatedAt,
          ...details,
        })
      : await create({ ...details, quantity: Number(fields.quantity) });
    if (!result.data) {
      saving.current = false;
      return;
    }
    if (loaded) editDrafts.delete(loaded);
    else setFields(initial);
    setSubmitted(false);
    onSaved(result.data);
    onClose();
  }

  return (
    <Sheet
      open={open}
      title={item ? 'Edit item' : 'New item'}
      busy={isLoading}
      footer={<Button label={saveLabel} onPress={save} busy={isLoading} />}
      onClose={() => {
        if (loaded) editDrafts.set(loaded, fields);
        reset();
        onClose();
      }}
    >
      {loadError}
      {reloaded && (
        <Text
          style={[ui.body, { color: color.red }]}
          accessibilityLiveRegion='polite'
        >
          {conflict}
        </Text>
      )}
      {error && <ErrorCard error={error} retry={save} />}
      <Field label='Item name' {...field('name')} />
      <View style={[ui.row, { alignItems: 'flex-start' }]}>
        <View style={{ flex: 1 }}>
          <Field
            label='Selling price'
            prefix='₹'
            keyboardType='decimal-pad'
            {...field('sellingPrice')}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label='Buying price'
            prefix='₹'
            keyboardType='decimal-pad'
            {...field('purchasePrice')}
          />
        </View>
      </View>
      {!errors.sellingPrice && !errors.purchasePrice ? (
        <Text
          style={[ui.hint, { color: profit < 0 ? color.red : color.green }]}
        >
          Profit {money(profit / 100)} per {fields.units.toLowerCase()} (
          {Math.round((profit * 100) / price)}%)
        </Text>
      ) : (
        <Text style={ui.hint}>Buying price is not printed on bills.</Text>
      )}
      <Text style={ui.label}>Sold by</Text>
      <View style={[ui.row, { gap: 6, flexWrap: 'wrap' }]}>
        {['Piece', 'KG'].map((units) => {
          const selected =
            units === 'KG'
              ? fields.units.toLowerCase() === 'kg'
              : /^(pcs?|pieces?)$/i.test(fields.units);
          return (
            <Pressable
              key={units}
              accessibilityRole='radio'
              accessibilityState={{ checked: selected }}
              onPress={() => setFields({ ...fields, units })}
              style={[
                ui.card,
                {
                  backgroundColor: selected ? color.ink : color.white,
                  minHeight: 44,
                  borderRadius: 12,
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingHorizontal: 10,
                  flexGrow: 1,
                },
              ]}
            >
              <Text
                style={[
                  ui.label,
                  { fontSize: 14, color: selected ? color.white : color.ink },
                ]}
              >
                {units}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {item ? (
        <Text style={ui.hint}>Old bills keep their names and prices.</Text>
      ) : (
        <Field
          label={
            fields.units === 'Piece' ? 'Pieces in stock now' : 'KG in stock now'
          }
          placeholder='0'
          keyboardType='decimal-pad'
          {...field('quantity')}
        />
      )}
    </Sheet>
  );
}
