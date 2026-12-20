import { useEffect, useState } from 'react';
import { Keyboard, Pressable, Switch, Text, View } from 'react-native';
import Trash2 from 'lucide-react-native/icons/trash-2';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { api } from '@/data/api';
import { allItemsQuery } from './after-save';
import { money } from '@/format';
import { Button, Field, IconButton } from '@/ui/controls';
import { Sheet } from '@/ui/sheet';
import { color, ui } from '@/ui/theme';
import {
  changeLine,
  isKg,
  lineAmount,
  newKey,
  type Line,
  type StockSnapshot,
} from './draft';
import { countText } from './parts';

const pricePattern = /^\d+(\.\d{1,2})?$/;
export function parseRupees(text: string) {
  const value = text.replace(/,/g, '').trim();
  return pricePattern.test(value) ? Math.round(Number(value) * 100) : null;
}
export function rupeesText(paise: number) {
  return paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100);
}
const quantityPattern = /^\d+(\.\d{1,3})?$/;
const wholePattern = /^\d+$/;

export function blankService(): Line {
  return {
    kind: 'service',
    key: newKey(),
    name: '',
    units: 'Piece',
    price: 0,
    quantity: 1,
  };
}

// Lines from a saved bill carry no stock record; look the item up by ID when its sheet opens.
function useStock(line: Line | null) {
  const itemId = line?.kind === 'stock' && !line.stock ? line.itemId : null;
  const lookup = api.useInventoryQuery(allItemsQuery, { skip: !itemId });
  if (line?.kind !== 'stock') return { stock: undefined, lookup: null };
  if (line.stock) return { stock: line.stock, lookup: null };
  const items = lookup.data?.items ?? [];
  const found = items.find((item) => item._id === itemId);
  const listCut = !!lookup.data && lookup.data.totalResults > items.length;
  return {
    stock: found as StockSnapshot | undefined,
    lookup: lookup.isFetching
      ? 'loading'
      : lookup.error
      ? lookup.error
      : found
      ? null
      : listCut
      ? { message: `The store has more than ${items.length} items.` }
      : 'missing',
  } as const;
}

export function LineSheet({
  line,
  isNew,
  onClose,
  onSave,
  onRemove,
}: {
  line: Line | null;
  isNew?: boolean;
  onClose: () => void;
  onSave: (line: Line) => void;
  onRemove: (line: Line) => void;
}) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [makeUsual, setMakeUsual] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const { stock, lookup } = useStock(line);
  useEffect(() => {
    if (!line) return;
    setName(line.name);
    setPrice(line.price || line.kind === 'stock' ? rupeesText(line.price) : '');
    setQuantity(countText(line.quantity));
    setMakeUsual(line.kind === 'stock' && line.makeUsual);
    setSubmitted(false);
  }, [line]);

  const service = line?.kind === 'service';
  const pricePaise = parseRupees(price);
  const kg = isKg(line?.units ?? '');
  const count = (kg ? quantityPattern : wholePattern).test(quantity.trim())
    ? Number(quantity)
    : null;
  const usual = stock ? Math.round(stock.sellingPrice * 100) : null;
  const errors = {
    name: service && !name.trim() ? 'Enter what the service is.' : '',
    price:
      pricePaise === null ? 'Enter a price with up to two decimal places.' : '',
    quantity: count
      ? ''
      : kg
      ? 'Enter a quantity above zero, with up to three decimal places.'
      : 'Enter a whole number above zero.',
  };
  const preview =
    line && pricePaise !== null && count
      ? lineAmount(changeLine(line, { price: pricePaise, quantity: count }))
      : null;

  function save() {
    Keyboard.dismiss();
    setSubmitted(true);
    if (!line || Object.values(errors).some(Boolean)) return;
    const changed = changeLine(line, {
      name: service ? name.trim() : line.name,
      price: pricePaise!,
      quantity: count!,
    });
    onSave(
      changed.kind === 'stock'
        ? { ...changed, stock, makeUsual: makeUsual && usual !== pricePaise }
        : changed
    );
    onClose();
  }

  const title = service
    ? isNew
      ? 'Service'
      : name || 'Service'
    : line?.name ?? '';
  return (
    <Sheet open={!!line} title={title} onClose={onClose}>
      {line?.kind === 'stock' && (
        <Text style={[ui.hint, { marginTop: -12 }]}>
          {stock
            ? `${countText(stock.quantity)} in stock · usual price ${money(
                stock.sellingPrice
              )}`
            : lookup === 'loading'
            ? 'Loading the stock count…'
            : lookup === 'missing'
            ? 'This item is no longer in stock.'
            : ''}
        </Text>
      )}
      {lookup && typeof lookup === 'object' && (
        <Text style={[ui.hint, { color: color.red }]}>
          Could not load this item from stock: {lookup.message}
        </Text>
      )}
      {service && (
        <Field
          sheet
          label='Service name'
          placeholder='Bit grinding'
          value={name}
          onChangeText={setName}
          error={submitted ? errors.name : undefined}
        />
      )}
      <Field
        sheet
        label={service ? 'Price' : 'Price on this bill'}
        prefix='₹'
        keyboardType='decimal-pad'
        selectTextOnFocus
        value={price}
        onChangeText={setPrice}
        error={submitted ? errors.price : undefined}
        style={{ fontSize: 26 }}
      />
      {usual !== null && pricePaise !== usual && (
        <Button
          variant='secondary'
          label={'Back to usual ' + money(usual / 100)}
          onPress={() => {
            setPrice(rupeesText(usual));
            setMakeUsual(false);
          }}
          style={{ alignSelf: 'flex-start', minHeight: 44 }}
        />
      )}
      <Field
        sheet
        label={kg ? 'How many KG' : 'How many'}
        keyboardType={kg ? 'decimal-pad' : 'number-pad'}
        selectTextOnFocus
        value={quantity}
        onChangeText={setQuantity}
        error={submitted ? errors.quantity : undefined}
      />
      {line?.kind === 'stock' &&
        usual !== null &&
        pricePaise !== null &&
        pricePaise !== usual && (
          <Pressable
            accessibilityRole='switch'
            accessibilityState={{ checked: makeUsual }}
            onPress={() => setMakeUsual(!makeUsual)}
            style={[
              ui.row,
              {
                alignItems: 'flex-start',
                padding: 16,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: makeUsual ? '#B7DFC3' : color.line,
                backgroundColor: makeUsual ? color.mint : color.white,
              },
            ]}
          >
            <Switch
              value={makeUsual}
              onValueChange={setMakeUsual}
              trackColor={{ true: color.green, false: color.border }}
              thumbColor={color.white}
            />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={ui.label}>
                Make {money(pricePaise / 100)} the usual price
              </Text>
              <Text style={ui.hint}>
                Stock price changes from {money(usual / 100)} to{' '}
                {money(pricePaise / 100)} when the invoice is made. Leave this
                off for a one-time price.
              </Text>
            </View>
          </Pressable>
        )}
      <View style={ui.spread}>
        <Text style={ui.body}>Line total</Text>
        <Text style={[ui.amount, { fontSize: 21 }]}>
          {preview === null ? '—' : money(preview / 100)}
        </Text>
      </View>
      <Button label={isNew ? 'Add to bill' : 'Update line'} onPress={save} />
      {!isNew && line && (
        <Button
          variant='danger'
          icon={Trash2}
          label='Remove from bill'
          onPress={() => {
            onRemove(line);
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}

export function TextSheet({
  open,
  title,
  label,
  initial,
  help,
  keyboard = 'default',
  multiline,
  validate,
  onClose,
  onSave,
}: {
  open: boolean;
  title: string;
  label: string;
  initial: string;
  help?: string;
  keyboard?: 'default' | 'decimal-pad';
  multiline?: boolean;
  validate?: (value: string) => string | undefined;
  onClose: () => void;
  onSave: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (open) {
      setValue(initial);
      setError(undefined);
    }
  }, [open, initial]);
  function save() {
    const problem = validate?.(value);
    setError(problem);
    if (problem) return;
    Keyboard.dismiss();
    onSave(value);
    onClose();
  }
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <Field
        sheet
        autoFocus
        label={label}
        help={help}
        error={error}
        value={value}
        onChangeText={setValue}
        keyboardType={keyboard}
        prefix={keyboard === 'decimal-pad' ? '₹' : undefined}
        autoCapitalize={multiline ? 'sentences' : 'characters'}
        multiline={multiline}
        selectTextOnFocus
        style={
          multiline
            ? { minHeight: 96, textAlignVertical: 'top', paddingTop: 14 }
            : undefined
        }
      />
      <Button label='Done' onPress={save} />
    </Sheet>
  );
}

const weekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
function sameDay(a: Date, b: Date) {
  return a.toDateString() === b.toDateString();
}

export function DateSheet({
  open,
  value,
  onClose,
  onSave,
}: {
  open: boolean;
  value: string;
  onClose: () => void;
  onSave: (iso: string) => void;
}) {
  const selected = new Date(value);
  const [month, setMonth] = useState(
    () => new Date(selected.getFullYear(), selected.getMonth(), 1)
  );
  useEffect(() => {
    if (open)
      setMonth(new Date(selected.getFullYear(), selected.getMonth(), 1));
  }, [open]);
  const first = month.getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: first + days }, (_, index) =>
    index < first
      ? null
      : new Date(month.getFullYear(), month.getMonth(), index - first + 1)
  );
  const today = new Date();
  function pick(day: Date) {
    const next = new Date(selected);
    next.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
    onSave(next.toISOString());
    onClose();
  }
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return (
    <Sheet open={open} title='Invoice date' onClose={onClose}>
      <View style={[ui.row, { gap: 8 }]}>
        <Button
          variant='secondary'
          label='Today'
          onPress={() => pick(today)}
          style={{ flex: 1, minHeight: 44 }}
        />
        <Button
          variant='secondary'
          label='Yesterday'
          onPress={() => pick(yesterday)}
          style={{ flex: 1, minHeight: 44 }}
        />
      </View>
      <View style={ui.spread}>
        <IconButton
          label='Previous month'
          icon={ChevronLeft}
          onPress={() =>
            setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))
          }
        />
        <Text style={ui.label}>
          {month.toLocaleDateString('en-IN', {
            month: 'long',
            year: 'numeric',
          })}
        </Text>
        <IconButton
          label='Next month'
          icon={ChevronRight}
          onPress={() =>
            setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))
          }
        />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {weekdays.map((day, index) => (
          <Text
            key={index}
            style={[ui.hint, { width: '14.28%', textAlign: 'center' }]}
          >
            {day}
          </Text>
        ))}
        {cells.map((day, index) => {
          const chosen = day && sameDay(day, selected);
          return (
            <View
              key={index}
              style={{ width: '14.28%', aspectRatio: 1, padding: 2 }}
            >
              {day && (
                <Pressable
                  accessibilityRole='button'
                  accessibilityLabel={day.toDateString()}
                  accessibilityState={{ selected: !!chosen }}
                  onPress={() => pick(day)}
                  style={{
                    flex: 1,
                    borderRadius: 22,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: chosen ? color.ink : 'transparent',
                    borderWidth: sameDay(day, today) && !chosen ? 1 : 0,
                    borderColor: color.border,
                  }}
                >
                  <Text
                    style={[
                      ui.label,
                      { color: chosen ? color.white : color.ink },
                    ]}
                  >
                    {day.getDate()}
                  </Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}
