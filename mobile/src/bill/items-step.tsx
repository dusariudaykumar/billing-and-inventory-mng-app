import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  FadeIn,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useForm, useWatch } from 'react-hook-form';
import { useCSSVariable } from 'uniwind';
import * as Haptics from 'expo-haptics';
import Search from 'lucide-react-native/icons/search';
import Plus from 'lucide-react-native/icons/plus';
import Wrench from 'lucide-react-native/icons/wrench';
import PackagePlus from 'lucide-react-native/icons/package-plus';
import Pencil from 'lucide-react-native/icons/pencil';
import Trash2 from 'lucide-react-native/icons/trash-2';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { api } from '@/data/api';
import type { Item } from '@/data/types';
import { isKg, money } from '@/format';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { FormField } from '@/ui/form-field';
import { ListRow } from '@/ui/list';
import { motion } from '@/ui/motion';
import {
  addStockItem,
  changeLine,
  lineAmount,
  stockAfter,
  type BillMode,
  type Draft,
  type CustomLine,
  type Line,
} from './draft';
import {
  CollapsingRow,
  countText,
  LineChip,
  rateText,
  Stepper,
  useDebounced,
} from './parts';

// The server matches any word, so "45 mm" also finds "Hammer oil"; names with every word come first.
function matchRank(name: string, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const lower = name.toLowerCase();
  return words.every((word) => lower.includes(word)) ? 0 : 1;
}

function stockLabel(item: Item) {
  return item.quantity > 0 && item.quantity < 10
    ? `${countText(item.quantity)} left`
    : `${countText(item.quantity)} in stock`;
}

function LineRow({
  line,
  mode,
  onOpen,
  onQuantity,
  onRemove,
  onReplace,
}: {
  line: Line;
  mode: BillMode;
  onOpen: () => void;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
  onReplace: () => void;
}) {
  const [card, cream] = useCSSVariable(['--color-card', '--color-cream']);
  const flash = useSharedValue(1);
  useEffect(() => {
    flash.value = withTiming(0, { duration: motion.flash });
  }, [flash]);
  // Opaque colours: a see-through highlight let the red remove action behind the row show.
  const highlight = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      flash.value,
      [0, 1],
      [String(card), String(cream)]
    ),
  }));
  const after = line.kind === 'stock' ? stockAfter(line, mode) : null;
  const short =
    line.kind === 'stock' && line.stock && after !== null && after < 0;
  return (
    <ReanimatedSwipeable
      friction={1.5}
      rightThreshold={80}
      overshootRight={false}
      onSwipeableOpen={onRemove}
      renderRightActions={() => (
        <View
          accessibilityLabel='Swipe to remove'
          className='bg-destructive flex-1 items-end justify-center px-6'
        >
          <Icon as={Trash2} size={22} className='text-destructive-foreground' />
        </View>
      )}
    >
      {/* bg-card: a re-render can drop the animated colour for a frame, and the red remove action behind must not show. */}
      <Animated.View className='bg-card' style={highlight}>
        <Pressable
          accessibilityRole='button'
          accessibilityHint='Change price or quantity'
          onPress={onOpen}
          android_ripple={{ color: '#80808033' }}
          className='flex-row items-start gap-3 p-4'
        >
          <View className='flex-1 gap-1'>
            <View className='flex-row flex-wrap items-center gap-x-2 gap-y-1'>
              <Text variant='label' numberOfLines={2} className='max-w-full'>
                {line.name}
              </Text>
              <LineChip line={line} />
            </View>
            <View className='flex-row items-center gap-1.5'>
              <Text variant='hint' className='shrink'>
                {line.kind !== 'service' && rateText(line) + ' = '}
                <Text variant='hint' className='font-label text-foreground'>
                  {money(lineAmount(line) / 100)}
                </Text>
              </Text>
              <Icon as={Pencil} size={15} className='text-blue' />
            </View>
            {short && line.kind === 'stock' && (
              <View className='flex-row items-start gap-1.5'>
                <Icon
                  as={TriangleAlert}
                  size={15}
                  className='text-amber mt-0.5'
                />
                <Text variant='hint' className='text-amber flex-1'>
                  Stock shows {countText(line.stock!.quantity)}. It will show{' '}
                  {countText(after!)}.
                </Text>
              </View>
            )}
            {line.kind === 'stock' && line.removedFromStock && (
              <View className='gap-2'>
                <Text variant='hint' className='text-red'>
                  {line.removedFromStock}
                </Text>
                <View className='flex-row items-center gap-2'>
                  <Button
                    variant='destructive'
                    size='sm'
                    className='flex-1'
                    onPress={onRemove}
                  >
                    <Text>Remove</Text>
                  </Button>
                  <Button
                    variant='secondary'
                    size='sm'
                    className='flex-1'
                    onPress={onReplace}
                  >
                    <Text>Replace</Text>
                  </Button>
                </View>
              </View>
            )}
          </View>
          {line.kind === 'service' ? null : isKg(line.units) ? (
            <Text variant='label' className='pt-0.5'>
              {countText(line.quantity)}
              {'\u00a0'}KG
            </Text>
          ) : (
            <Stepper
              label={line.name}
              value={line.quantity}
              onChange={onQuantity}
            />
          )}
        </Pressable>
      </Animated.View>
    </ReanimatedSwipeable>
  );
}

export function ItemsStep({
  draft,
  mode,
  update,
  leaving,
  removeLine,
  finishRemove,
  openLine,
  openCustom,
  openNewItem,
}: {
  draft: Draft;
  mode: BillMode;
  update: (change: (draft: Draft) => Draft) => void;
  leaving: ReadonlySet<string>;
  removeLine: (line: Line) => void;
  finishRemove: (line: Line) => void;
  openLine: (line: Line) => void;
  openCustom: (kind: CustomLine['kind']) => void;
  openNewItem: () => void;
}) {
  const form = useForm({ defaultValues: { search: '' } });
  const search = useWatch({ control: form.control, name: 'search' });
  const query = useDebounced(search.trim());
  const stock = api.useInventoryQuery({
    page: 1,
    limit: 30,
    ...(query ? { search: query } : {}),
  });
  const onBill = new Set(
    draft.lines.flatMap((line) => (line.kind === 'stock' ? [line.itemId] : []))
  );
  const available = stock.currentData?.items
    .filter((item) => !onBill.has(item._id))
    .sort((a, b) => matchRank(a.name, query) - matchRank(b.name, query));
  const short = draft.lines.some((line) => {
    const after =
      line.kind === 'stock' && line.stock ? stockAfter(line, mode) : null;
    return after !== null && after < 0;
  });

  function setLine(key: string, change: (line: Line) => Line) {
    update((current) => ({
      ...current,
      lines: current.lines.map((line) =>
        line.key === key ? change(line) : line
      ),
    }));
  }

  function add(item: Item) {
    update((current) => ({
      ...current,
      lines: addStockItem(current.lines, item),
    }));
    form.setValue('search', '');
    void Haptics.selectionAsync();
  }

  const billLines = (
    <View key='bill' className='gap-3.5'>
      <View className='flex-row items-center justify-between gap-2'>
        <Text variant='label'>On this bill</Text>
        {draft.lines.length > 0 && (
          <Text variant='hint'>Tap a line to change price</Text>
        )}
      </View>
      {draft.lines.length === 0 ? (
        <Text variant='hint'>
          Nothing on this bill yet. Add items from stock, or add a service.
        </Text>
      ) : (
        <Card>
          {draft.lines.map((line, index) => (
            <CollapsingRow
              key={line.key}
              leaving={leaving.has(line.key)}
              onGone={() => finishRemove(line)}
            >
              <Animated.View entering={FadeIn.duration(motion.insert)}>
                {index > 0 && <Separator />}
                <LineRow
                  line={line}
                  mode={mode}
                  onOpen={() => openLine(line)}
                  onQuantity={(quantity) =>
                    setLine(line.key, (current) =>
                      changeLine(current, { quantity })
                    )
                  }
                  onRemove={() => removeLine(line)}
                  onReplace={() => {
                    removeLine(line);
                    form.setValue('search', line.name);
                  }}
                />
              </Animated.View>
            </CollapsingRow>
          ))}
        </Card>
      )}
      {short && (
        <Text variant='hint'>
          Nothing stops the bill. Fix the count later from the Stock tab if you
          want.
        </Text>
      )}
    </View>
  );
  const stockRows = (
    <View key='stock' className='gap-3.5'>
      <Text variant='label' className='mt-1.5'>
        {query ? 'Stock matching “' + query + '”' : 'Add from stock'}
      </Text>
      {stock.error && <ErrorCard error={stock.error} retry={stock.refetch} />}
      {stock.isFetching && !stock.currentData && <SkeletonRows />}
      {available &&
        available.length === 0 &&
        (query ? (
          <EmptyState
            message={`No stock item matches “${query}”.`}
            label='New item to stock'
            onPress={openNewItem}
          />
        ) : (
          <Text variant='hint'>Every stock item is already on this bill.</Text>
        ))}
      {available && available.length > 0 && (
        <Card>
          {available.map((item, index) => (
            <View key={item._id}>
              {index > 0 && <Separator />}
              <ListRow
                title={item.name}
                subtitle={`${money(item.sellingPrice)} · ${stockLabel(item)}`}
                onPress={() => add(item)}
                trailing={
                  <Button
                    variant='secondary'
                    size='sm'
                    className='px-3.5'
                    onPress={() => add(item)}
                  >
                    <Icon as={Plus} size={22} />
                    <Text>Add</Text>
                  </Button>
                }
              />
            </View>
          ))}
        </Card>
      )}
    </View>
  );

  return (
    <View className='gap-3.5'>
      <FormField
        control={form.control}
        name='search'
        label='Search stock'
        placeholder='Search stock, or type a new item'
        autoCorrect={false}
        returnKeyType='search'
        suffix={
          <Icon as={Search} size={20} className='text-muted-foreground' />
        }
      />
      <View className='flex-row flex-wrap gap-2'>
        <Button variant='outline' size='sm' onPress={openNewItem}>
          <Icon as={Plus} size={20} />
          <Text>New item to stock</Text>
        </Button>
        <Button
          variant='outline'
          size='sm'
          onPress={() => openCustom('custom')}
        >
          <Icon as={PackagePlus} size={20} />
          <Text>Custom item</Text>
        </Button>
        <Button
          variant='outline'
          size='sm'
          onPress={() => openCustom('service')}
        >
          <Icon as={Wrench} size={20} />
          <Text>Service</Text>
        </Button>
      </View>
      {/* Keyed blocks move instead of mounting again, so the lines do not replay their added-line flash. */}
      {query ? [stockRows, billLines] : [billLines, stockRows]}
    </View>
  );
}
