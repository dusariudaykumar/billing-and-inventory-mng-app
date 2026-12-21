import { useMemo, useState } from 'react';
import { Keyboard, Pressable, Switch, View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Trash2 from 'lucide-react-native/icons/trash-2';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { api } from '@/data/api';
import { isKg, money } from '@/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { FormField } from '@/ui/form-field';
import { Sheet } from '@/ui/sheet';
import { allItemsQuery } from './after-save';
import {
  changeLine,
  lineAmount,
  newKey,
  type CustomLine,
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
// FormField passes className straight to the input, so a bigger font must repeat its input classes.
const bigInput =
  'min-h-[50px] flex-1 rounded-none border-0 bg-transparent px-0 text-[26px]';

// Units and quantity as the web saves them: a Custom item counts Pieces, a Service has no quantity.
export function blankCustomLine(kind: CustomLine['kind']): CustomLine {
  return kind === 'service'
    ? { kind, key: newKey(), name: '', units: '', price: 0, quantity: 0 }
    : { kind, key: newKey(), name: '', units: 'Piece', price: 0, quantity: 1 };
}

const customCopy = {
  custom: {
    title: 'Custom item',
    nameLabel: 'Name',
    placeholder: 'Item name',
    nameMissing: 'Enter the item name.',
  },
  service: {
    title: 'Service',
    nameLabel: 'Service name',
    placeholder: 'Bit grinding',
    nameMissing: 'Enter what the service is.',
  },
};

// Lines from a saved bill carry no stock record; look the item up by ID when its sheet opens.
function useStock(line: Line) {
  const itemId = line.kind === 'stock' && !line.stock ? line.itemId : null;
  const lookup = api.useInventoryQuery(allItemsQuery, { skip: !itemId });
  if (line.kind !== 'stock') return { stock: undefined, lookup: null };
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

function lineSchema(kind: Line['kind'], kg: boolean) {
  return z.object({
    name:
      kind === 'stock'
        ? z.string()
        : z.string().trim().min(1, customCopy[kind].nameMissing),
    price: z
      .string()
      .refine(
        (value) => parseRupees(value) !== null,
        'Enter a price with up to two decimal places.'
      ),
    quantity: z
      .string()
      .refine(
        (value) =>
          kind === 'service' ||
          ((kg ? quantityPattern : wholePattern).test(value.trim()) &&
            Number(value) > 0),
        kg
          ? 'Enter a quantity above zero, with up to three decimal places.'
          : 'Enter a whole number above zero.'
      ),
  });
}
type LineForm = z.input<ReturnType<typeof lineSchema>>;

type LineSheetProps = {
  line: Line | null;
  isNew?: boolean;
  onClose: () => void;
  onSave: (line: Line) => void;
  onRemove: (line: Line) => void;
};

export function LineSheet({ line, ...props }: LineSheetProps) {
  return line ? <LineEditor key={line.key} line={line} {...props} /> : null;
}

function LineEditor({
  line,
  isNew,
  onClose,
  onSave,
  onRemove,
}: LineSheetProps & { line: Line }) {
  const custom = line.kind === 'stock' ? null : customCopy[line.kind];
  const service = line.kind === 'service';
  const kg = isKg(line.units);
  const schema = useMemo(() => lineSchema(line.kind, kg), [line.kind, kg]);
  const form = useForm<LineForm>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: line.name,
      price: line.price || line.kind === 'stock' ? rupeesText(line.price) : '',
      quantity: countText(line.quantity),
    },
  });
  const [name, price, quantity] = useWatch({
    control: form.control,
    name: ['name', 'price', 'quantity'],
  });
  const [makeUsual, setMakeUsual] = useState(
    line.kind === 'stock' && line.makeUsual
  );
  const { stock, lookup } = useStock(line);

  const pricePaise = parseRupees(price);
  const count = service
    ? 0
    : schema.shape.quantity.safeParse(quantity).success
      ? Number(quantity)
      : null;
  const usual = stock ? Math.round(stock.sellingPrice * 100) : null;
  const preview =
    pricePaise !== null && count !== null
      ? lineAmount(changeLine(line, { price: pricePaise, quantity: count }))
      : null;

  function submitValues(values: LineForm) {
    const paise = parseRupees(values.price)!;
    const changed = changeLine(line, {
      name: custom ? values.name.trim() : line.name,
      price: paise,
      quantity: service ? 0 : Number(values.quantity),
    });
    onSave(
      changed.kind === 'stock'
        ? { ...changed, stock, makeUsual: makeUsual && usual !== paise }
        : changed
    );
    onClose();
  }
  function save() {
    Keyboard.dismiss();
    void form.handleSubmit(submitValues)();
  }

  const title = custom
    ? isNew
      ? custom.title
      : name || custom.title
    : line.name;
  return (
    <Sheet
      open
      title={title}
      onClose={onClose}
      footer={
        <View className='gap-2.5'>
          <Button onPress={save}>
            <Text>{isNew ? 'Add to bill' : 'Update line'}</Text>
          </Button>
          {!isNew && (
            <Button
              variant='destructive'
              onPress={() => {
                onRemove(line);
                onClose();
              }}
            >
              <Icon as={Trash2} size={22} />
              <Text>Remove from bill</Text>
            </Button>
          )}
        </View>
      }
    >
      {line.kind === 'stock' && (
        <Text variant='hint' className='-mt-3'>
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
        <Text variant='hint' className='text-red'>
          Could not load this item from stock: {lookup.message}
        </Text>
      )}
      {custom && (
        <FormField
          sheet
          control={form.control}
          name='name'
          label={custom.nameLabel}
          placeholder={custom.placeholder}
        />
      )}
      <FormField
        sheet
        control={form.control}
        name='price'
        label={custom ? 'Price' : 'Price on this bill'}
        prefix='₹'
        keyboardType='decimal-pad'
        selectTextOnFocus
        className={bigInput}
      />
      {usual !== null && pricePaise !== usual && (
        <Button
          variant='secondary'
          size='sm'
          className='self-start'
          onPress={() => {
            form.setValue('price', rupeesText(usual));
            setMakeUsual(false);
          }}
        >
          <Text>{'Back to usual ' + money(usual / 100)}</Text>
        </Button>
      )}
      {!service && (
        <FormField
          sheet
          control={form.control}
          name='quantity'
          label={kg ? 'How many KG' : 'How many'}
          keyboardType={kg ? 'decimal-pad' : 'number-pad'}
          selectTextOnFocus
        />
      )}
      {line.kind === 'stock' &&
        usual !== null &&
        pricePaise !== null &&
        pricePaise !== usual && (
          <Pressable
            accessibilityRole='switch'
            accessibilityState={{ checked: makeUsual }}
            onPress={() => setMakeUsual(!makeUsual)}
            className={cn(
              'flex-row items-start gap-3 rounded-2xl border p-4',
              makeUsual ? 'bg-mint border-green/25' : 'bg-card border-border'
            )}
          >
            <Switch
              value={makeUsual}
              onValueChange={setMakeUsual}
              trackColorOnClassName='accent-green'
              trackColorOffClassName='accent-input'
              thumbColorClassName='accent-white'
            />
            <View className='flex-1 gap-1'>
              <Text variant='label'>
                Make {money(pricePaise / 100)} the usual price
              </Text>
              <Text variant='hint'>
                Stock price changes from {money(usual / 100)} to{' '}
                {money(pricePaise / 100)} when the invoice is made. Leave this
                off for a one-time price.
              </Text>
            </View>
          </Pressable>
        )}
      <View className='flex-row items-center justify-between gap-2'>
        <Text>Line total</Text>
        <Text variant='amount' className='text-[21px] leading-[31px]'>
          {preview === null ? '—' : money(preview / 100)}
        </Text>
      </View>
    </Sheet>
  );
}

type TextSheetProps = {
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
};

export function TextSheet({ open, ...props }: TextSheetProps) {
  return open ? <TextEditor {...props} /> : null;
}

function TextEditor({
  title,
  label,
  initial,
  help,
  keyboard = 'default',
  multiline,
  validate,
  onClose,
  onSave,
}: Omit<TextSheetProps, 'open'>) {
  const schema = useMemo(
    () =>
      z.object({
        value: z.string().superRefine((value, context) => {
          const problem = validate?.(value);
          if (problem) context.addIssue({ code: 'custom', message: problem });
        }),
      }),
    [validate]
  );
  const form = useForm<{ value: string }>({
    resolver: zodResolver(schema),
    defaultValues: { value: initial },
  });
  function save() {
    void form.handleSubmit(({ value }) => {
      Keyboard.dismiss();
      onSave(value);
      onClose();
    })();
  }
  return (
    <Sheet
      open
      title={title}
      onClose={onClose}
      footer={
        <Button onPress={save}>
          <Text>Done</Text>
        </Button>
      }
    >
      <FormField
        sheet
        autoFocus
        control={form.control}
        name='value'
        label={label}
        help={help}
        keyboardType={keyboard}
        prefix={keyboard === 'decimal-pad' ? '₹' : undefined}
        autoCapitalize={multiline ? 'sentences' : 'characters'}
        multiline={multiline}
        selectTextOnFocus
        {...(multiline && {
          className:
            'min-h-24 flex-1 rounded-none border-0 bg-transparent px-0 pt-3.5 align-top',
        })}
      />
    </Sheet>
  );
}

const weekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
function sameDay(a: Date, b: Date) {
  return a.toDateString() === b.toDateString();
}

type DateSheetProps = {
  open: boolean;
  value: string;
  onClose: () => void;
  onSave: (iso: string) => void;
};

export function DateSheet({ open, ...props }: DateSheetProps) {
  return open ? <DatePicker {...props} /> : null;
}

function DatePicker({ value, onClose, onSave }: Omit<DateSheetProps, 'open'>) {
  const selected = new Date(value);
  const [month, setMonth] = useState(
    () => new Date(selected.getFullYear(), selected.getMonth(), 1)
  );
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
    <Sheet open title='Invoice date' onClose={onClose}>
      <View className='flex-row items-center gap-2'>
        <Button
          variant='secondary'
          size='sm'
          className='flex-1'
          onPress={() => pick(today)}
        >
          <Text>Today</Text>
        </Button>
        <Button
          variant='secondary'
          size='sm'
          className='flex-1'
          onPress={() => pick(yesterday)}
        >
          <Text>Yesterday</Text>
        </Button>
      </View>
      <View className='flex-row items-center justify-between gap-2'>
        <Button
          size='icon'
          variant='outline'
          accessibilityLabel='Previous month'
          onPress={() =>
            setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))
          }
        >
          <Icon as={ChevronLeft} size={22} />
        </Button>
        <Text variant='label'>
          {month.toLocaleDateString('en-IN', {
            month: 'long',
            year: 'numeric',
          })}
        </Text>
        <Button
          size='icon'
          variant='outline'
          accessibilityLabel='Next month'
          onPress={() =>
            setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))
          }
        >
          <Icon as={ChevronRight} size={22} />
        </Button>
      </View>
      <View className='flex-row flex-wrap'>
        {weekdays.map((day, index) => (
          <Text key={index} variant='hint' className='w-[14.28%] text-center'>
            {day}
          </Text>
        ))}
        {cells.map((day, index) => {
          const chosen = !!day && sameDay(day, selected);
          return (
            <View key={index} className='aspect-square w-[14.28%] p-0.5'>
              {day && (
                <Pressable
                  accessibilityRole='button'
                  accessibilityLabel={day.toDateString()}
                  accessibilityState={{ selected: chosen }}
                  onPress={() => pick(day)}
                  className={cn(
                    'flex-1 items-center justify-center rounded-[22px]',
                    chosen && 'bg-primary',
                    sameDay(day, today) && !chosen && 'border-input border'
                  )}
                >
                  <Text
                    variant='label'
                    className={chosen ? 'text-primary-foreground' : undefined}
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
