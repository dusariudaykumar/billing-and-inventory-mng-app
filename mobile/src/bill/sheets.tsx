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
import { groupIndian, readPrice, readQuantity, rupeesText } from '@/numbers';
import { numberField, useGroupedRupees } from '@/forms/number-field';
import { isPieces } from '@/stock/quantity';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { FormField } from '@/ui/form-field';
import { Sheet } from '@/ui/sheet';
import {
  changeLine,
  lineAmount,
  newKey,
  type CustomLine,
  type Line,
  type StockSnapshot,
} from './draft';
import { countText, stockCountText } from './parts';
import {
  addShopDays,
  compareShopDays,
  daysInMonth,
  monthsLong,
  moveToShopDay,
  sameShopDay,
  shopDay,
  weekdayOf,
  type ShopDay,
} from './shop-date';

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
  const lookup = api.useStockQuery(undefined, { skip: !itemId });
  if (line.kind !== 'stock') return { stock: undefined, lookup: null };
  if (line.stock) return { stock: line.stock, lookup: null };
  const found = lookup.data?.find((item) => item._id === itemId);
  return {
    stock: found as StockSnapshot | undefined,
    lookup: lookup.isFetching
      ? 'loading'
      : lookup.error
        ? lookup.error
        : found
          ? null
          : 'missing',
  } as const;
}

function lineSchema(kind: Line['kind'], pieces: boolean) {
  return z.object({
    name:
      kind === 'stock'
        ? z.string()
        : z.string().trim().min(1, customCopy[kind].nameMissing),
    price: numberField((value) => readPrice(value, { aboveZero: false })),
    quantity:
      kind === 'service'
        ? z.string()
        : numberField((value) =>
            readQuantity(value, { pieces, aboveZero: true })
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
  const pieces = isPieces(line.units);
  const schema = useMemo(
    () => lineSchema(line.kind, pieces),
    [line.kind, pieces]
  );
  const form = useForm<LineForm>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: line.name,
      price:
        line.price || line.kind === 'stock'
          ? groupIndian(rupeesText(line.price))
          : '',
      quantity: countText(line.quantity),
    },
  });
  const [price, quantity] = useWatch({
    control: form.control,
    name: ['price', 'quantity'],
  });
  const startedUsual = line.kind === 'stock' && !!line.makeUsual;
  const [makeUsual, setMakeUsual] = useState(startedUsual);
  const { stock, lookup } = useStock(line);
  useGroupedRupees(form, ['price']);
  const hasChanges = form.formState.isDirty || makeUsual !== startedUsual;

  const pricePaise = readPrice(price, { aboveZero: false }).value ?? null;
  const count = service
    ? 0
    : (readQuantity(quantity, { pieces, aboveZero: true }).value ?? null);
  const usual = stock ? Math.round(stock.sellingPrice * 100) : null;
  const preview =
    pricePaise !== null && count !== null
      ? lineAmount(changeLine(line, { price: pricePaise, quantity: count }))
      : null;

  function submitValues(values: LineForm) {
    const paise = readPrice(values.price, { aboveZero: false }).value!;
    const changed = changeLine(line, {
      name: custom ? values.name.trim() : line.name,
      price: paise,
      quantity: service
        ? 0
        : readQuantity(values.quantity, { pieces, aboveZero: true }).value!,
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

  // The sheet title stays one short line; a long item name reads in full in the body.
  const kind = service ? 'service' : 'item';
  const title = isNew && custom ? custom.title : 'Edit ' + kind;
  const saveLabel = isNew ? 'Add to bill' : 'Update ' + kind;
  return (
    <Sheet
      open
      title={title}
      onClose={onClose}
      hasChanges={hasChanges}
      footer={
        <Button onPress={save}>
          <Text>{saveLabel}</Text>
        </Button>
      }
    >
      {line.kind === 'stock' && (
        <Text variant='label' textBreakStrategy='balanced'>
          {line.name}
        </Text>
      )}
      {line.kind === 'stock' && (
        <Text variant='hint' className='-mt-2'>
          {stock
            ? `${stockCountText(stock.quantity, stock.units)} · usual price ${money(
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
          Could not load this item from stock. {lookup.message}
        </Text>
      )}
      {custom && (
        <FormField
          sheet
          control={form.control}
          name='name'
          label={custom.nameLabel}
          placeholder={custom.placeholder}
          returnKeyType='next'
          submitBehavior='submit'
          onSubmitEditing={() => form.setFocus('price')}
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
        {...(service
          ? { returnKeyType: 'done', onSubmitEditing: save }
          : {
              returnKeyType: 'next',
              submitBehavior: 'submit',
              onSubmitEditing: () => form.setFocus('quantity'),
            })}
      />
      {usual !== null && pricePaise !== usual && (
        <Button
          variant='secondary'
          size='sm'
          className='self-start'
          onPress={() => {
            form.setValue('price', groupIndian(rupeesText(usual)), {
              shouldDirty: true,
            });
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
          label={isKg(line.units) ? 'How many KG' : 'How many'}
          keyboardType={pieces ? 'number-pad' : 'decimal-pad'}
          selectTextOnFocus
          returnKeyType='done'
          onSubmitEditing={save}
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
                {'Make ' + money(pricePaise / 100) + ' the usual\u00a0price'}
              </Text>
              <Text variant='hint'>
                Stock price changes from {money(usual / 100)} to{' '}
                {money(pricePaise / 100)} when the invoice is made. Leave this
                off for a one-time price.
              </Text>
            </View>
          </Pressable>
        )}
      {!service && (
        <View className='flex-row flex-wrap items-center justify-between gap-x-2'>
          <Text>Item total</Text>
          <Text variant='amount' className='text-[21px] leading-[31px]'>
            {preview === null ? '—' : money(preview / 100)}
          </Text>
        </View>
      )}
      {!isNew && (
        <Pressable
          accessibilityRole='button'
          onPress={() => {
            onRemove(line);
            onClose();
          }}
          className='min-h-12 flex-row items-center gap-2 self-start'
        >
          <Icon as={Trash2} size={18} className='text-red' />
          <Text className='font-label text-red'>Remove from bill</Text>
        </Pressable>
      )}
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
  const isRupees = keyboard === 'decimal-pad';
  const form = useForm<{ value: string }>({
    resolver: zodResolver(schema),
    defaultValues: { value: isRupees ? groupIndian(initial) : initial },
  });
  useGroupedRupees(form, isRupees ? ['value'] : []);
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
      hasChanges={form.formState.isDirty}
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
        prefix={isRupees ? '₹' : undefined}
        autoCapitalize={multiline ? 'sentences' : 'characters'}
        multiline={multiline}
        {...(!multiline && { returnKeyType: 'done', onSubmitEditing: save })}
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
  const selected = shopDay(new Date(value));
  const today = shopDay(new Date());
  const [month, setMonth] = useState({
    year: selected.year,
    month: selected.month,
  });
  const first = weekdayOf({ ...month, day: 1 });
  const days = daysInMonth(month.year, month.month);
  const cells = Array.from({ length: first + days }, (_, index) =>
    index < first ? null : { ...month, day: index - first + 1 }
  );
  const isThisMonth =
    month.year === today.year && month.month === today.month;
  function pick(day: ShopDay) {
    onSave(moveToShopDay(value, day));
    onClose();
  }
  function showMonth(change: number) {
    const next = new Date(Date.UTC(month.year, month.month + change, 1));
    setMonth({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  }
  return (
    <Sheet open title='Invoice date' onClose={onClose}>
      <View className='flex-row items-center gap-2'>
        <Button
          variant='secondary'
          size='sm'
          className='min-h-12 flex-1'
          onPress={() => pick(today)}
        >
          <Text>Today</Text>
        </Button>
        <Button
          variant='secondary'
          size='sm'
          className='min-h-12 flex-1'
          onPress={() => pick(addShopDays(today, -1))}
        >
          <Text>Yesterday</Text>
        </Button>
      </View>
      <View className='flex-row items-center justify-between gap-2'>
        <Button
          size='icon'
          variant='outline'
          className='size-12'
          accessibilityLabel='Previous month'
          onPress={() => showMonth(-1)}
        >
          <Icon as={ChevronLeft} size={22} />
        </Button>
        <Text variant='label'>
          {monthsLong[month.month] + ' ' + month.year}
        </Text>
        {/* An invoice cannot be dated after today, so there is no later month to show. */}
        <Button
          size='icon'
          variant='outline'
          className={cn('size-12', isThisMonth && 'opacity-0')}
          disabled={isThisMonth}
          accessibilityLabel='Next month'
          onPress={() => showMonth(1)}
        >
          <Icon as={ChevronRight} size={22} />
        </Button>
      </View>
      {/* Narrower side margins give each of the seven day cells a 48 dp target on a 360 dp phone. */}
      <View className='-mx-2 flex-row flex-wrap'>
        {weekdays.map((day, index) => (
          <Text key={index} variant='hint' className='w-[14.28%] text-center'>
            {day}
          </Text>
        ))}
        {cells.map((day, index) => {
          const chosen = !!day && sameShopDay(day, selected);
          const future = !!day && compareShopDays(day, today) > 0;
          return (
            <View key={index} className='aspect-square w-[14.28%]'>
              {day && (
                <Pressable
                  accessibilityRole='button'
                  accessibilityLabel={`${day.day} ${monthsLong[day.month]} ${day.year}`}
                  accessibilityState={{ selected: chosen, disabled: future }}
                  disabled={future}
                  onPress={() => pick(day)}
                  className='flex-1 p-0.5'
                >
                  <View
                    className={cn(
                      'flex-1 items-center justify-center rounded-full',
                      chosen && 'bg-primary',
                      sameShopDay(day, today) && !chosen && 'border-input border'
                    )}
                  >
                    <Text
                      variant='label'
                      className={cn(
                        chosen && 'text-primary-foreground',
                        future && 'text-muted-foreground opacity-50'
                      )}
                    >
                      {day.day}
                    </Text>
                  </View>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}
