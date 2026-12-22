import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import Animated, {
  FadeIn,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { useCSSVariable } from 'uniwind';
import * as Haptics from 'expo-haptics';
import Search from 'lucide-react-native/icons/search';
import Plus from 'lucide-react-native/icons/plus';
import Pencil from 'lucide-react-native/icons/pencil';
import Trash2 from 'lucide-react-native/icons/trash-2';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import type { Item } from '@/data/types';
import { money, unitLabel } from '@/format';
import { isPieces } from '@/stock/quantity';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { FormField } from '@/ui/form-field';
import { motion } from '@/ui/motion';
import { AddChipRow } from './add-chip-row';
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
  LineName,
  rateText,
  stockCountText,
  Stepper,
  useDebounced,
  useLatest,
  type Measurable,
} from './parts';
import { withUnit } from './line-edits';

export type ScrollIntoView = (target: Measurable, keepInView?: Measurable) => void;

export type ItemSearch = UseFormReturn<{ search: string }>;

export function useItemSearch(): ItemSearch {
  return useForm({ defaultValues: { search: '' } });
}

/** Sits above the scrolling bill, so the next item can be searched however long the bill grows. */
export function ItemSearchBox({ search }: { search: ItemSearch }) {
  return (
    <View className='px-5 pt-4'>
      <FormField
        control={search.control}
        name='search'
        label='Search stock'
        placeholder='Find or add an item'
        autoCorrect={false}
        returnKeyType='search'
        suffix={<Icon as={Search} size={20} className='text-muted-foreground' />}
      />
    </View>
  );
}

// The server matches any word, so "45 mm" also finds "Hammer oil"; names with every word come first.
function matchRank(name: string, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const lower = name.toLowerCase();
  return words.every((word) => lower.includes(word)) ? 0 : 1;
}

function stockLabel(item: Item) {
  return item.quantity > 0 && item.quantity < 10
    ? stockCountText(item.quantity, item.units).replace(/ in stock$/, ' left')
    : stockCountText(item.quantity, item.units);
}

function StockRow({ item, onAdd }: { item: Item; onAdd: () => void }) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onAdd}
      android_ripple={{ color: '#80808033' }}
      className='bg-card gap-1 px-4 py-3'
    >
      {/* The button overlaps the row padding, so a one-line name keeps its price line right under it. */}
      <View className='flex-row items-center gap-3'>
        <Text variant='label' className='flex-1'>
          {item.name}
        </Text>
        <Button
          variant='secondary'
          size='sm'
          className='-my-2 min-h-12 px-3.5'
          accessibilityLabel={'Add ' + item.name}
          onPress={onAdd}
        >
          <Icon as={Plus} size={22} />
          <Text>Add</Text>
        </Button>
      </View>
      <Text variant='hint'>
        {money(item.sellingPrice) + ' · '}
        <Text
          variant='hint'
          className={item.quantity < 0 ? 'text-red' : undefined}
        >
          {stockLabel(item)}
        </Text>
      </Text>
    </Pressable>
  );
}

// Waits for the search to clear and the lines to move back above the stock list before measuring.
const revealDelay = 400;

function RevealOnMount({
  reveal,
  scrollIntoView,
  boxRef,
  children,
}: {
  reveal: boolean;
  scrollIntoView: ScrollIntoView;
  boxRef?: React.RefObject<React.ComponentRef<typeof View> | null>;
  children: React.ReactNode;
}) {
  const box = useRef<React.ComponentRef<typeof View>>(null);
  const [revealAtMount] = useState(reveal);
  const latestScroll = useLatest(scrollIntoView);
  useEffect(() => {
    if (!revealAtMount) return;
    const timer = setTimeout(() => {
      if (box.current) latestScroll.current(box.current);
    }, revealDelay);
    return () => clearTimeout(timer);
  }, [revealAtMount, latestScroll]);
  return (
    <View
      ref={(node) => {
        box.current = node;
        if (boxRef) boxRef.current = node;
      }}
      collapsable={false}
    >
      {children}
    </View>
  );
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
          className='gap-1 p-4'
        >
          {/* The stepper overlaps the row padding, so a one-line name keeps its price line right under it. */}
          <View className='flex-row items-center gap-3'>
            <View className='flex-1'>
              <LineName line={line} />
            </View>
            {line.kind === 'service' ? null : isPieces(line.units) ? (
              <View className='-my-2'>
                <Stepper
                  label={line.name}
                  value={line.quantity}
                  onChange={onQuantity}
                />
              </View>
            ) : (
              <Text variant='label'>
                {withUnit(countText(line.quantity), unitLabel(line.units))}
              </Text>
            )}
          </View>
          {/* The formula breaks only before its amount; the pencil stays beside the amount. */}
          <Text variant='hint'>
            {line.kind !== 'service' && rateText(line) + '\u00a0= '}
            <Text variant='hint' className='font-label text-foreground'>
              {money(lineAmount(line) / 100) + '\u00a0'}
            </Text>
            <Icon as={Pencil} size={15} className='text-blue' />
          </Text>
          {short && line.kind === 'stock' && (
            <View className='gap-0.5'>
              <View className='flex-row items-start gap-1.5'>
                <Icon
                  as={TriangleAlert}
                  size={15}
                  className='text-amber mt-0.5'
                />
                <Text variant='hint' className='text-amber flex-1'>
                  {stockCountText(after!, line.units) + ' after this\u00a0bill.'}
                </Text>
              </View>
              <Text variant='hint' textBreakStrategy='balanced'>
                {'You can still make this bill. Fix the stock count later in\u00a0Stock.'}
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
        </Pressable>
      </Animated.View>
    </ReanimatedSwipeable>
  );
}

export function ItemsStep({
  itemSearch,
  draft,
  mode,
  update,
  leaving,
  removeLine,
  finishRemove,
  openLine,
  openCustom,
  openNewItem,
  scrollIntoView,
  scrollToShowEnd,
  revealLines,
  onLinesRevealed,
}: {
  itemSearch: ItemSearch;
  draft: Draft;
  mode: BillMode;
  update: (change: (draft: Draft) => Draft) => void;
  leaving: ReadonlySet<string>;
  removeLine: (line: Line) => void;
  finishRemove: (line: Line) => void;
  openLine: (line: Line) => void;
  openCustom: (kind: CustomLine['kind']) => void;
  openNewItem: () => void;
  scrollIntoView: ScrollIntoView;
  scrollToShowEnd: (box: Measurable, lastPart: Measurable) => void;
  /** Scrolls the bill's lines into view once, for a bill restored under its notice bar. */
  revealLines: boolean;
  onLinesRevealed: () => void;
}) {
  const billLinesBox = useRef<React.ComponentRef<typeof View>>(null);
  const lastLineBox = useRef<React.ComponentRef<typeof View>>(null);
  const firstMatch = useRef<React.ComponentRef<typeof View>>(null);
  const lineKeys = draft.lines.map((line) => line.key).join('|');
  const [seenLines, setSeenLines] = useState<{
    keys: string;
    added?: string;
    removed?: boolean;
  }>({ keys: lineKeys });
  if (seenLines.keys !== lineKeys) {
    const before = new Set(seenLines.keys.split('|'));
    const now = new Set(draft.lines.map((line) => line.key));
    setSeenLines({
      keys: lineKeys,
      added: draft.lines.find((line) => !before.has(line.key))?.key,
      removed: [...before].some((key) => key !== '' && !now.has(key)),
    });
  }
  const addedKey = seenLines.added;
  const search = useWatch({ control: itemSearch.control, name: 'search' });
  const debounced = useDebounced(search.trim());
  // A cleared box ends the search at once, so the added item never shows a false "no match".
  const query = search.trim() ? debounced : '';
  const stock = api.useInventoryQuery({
    page: 1,
    limit: 30,
    ...(query ? { search: query } : {}),
  });
  useReloadOnReturn(stock.refetch);
  const onBill = new Set(
    draft.lines.flatMap((line) => (line.kind === 'stock' ? [line.itemId] : []))
  );
  const available = stock.currentData?.items
    .filter((item) => !onBill.has(item._id))
    .sort((a, b) => matchRank(a.name, query) - matchRank(b.name, query));
  const firstMatchId = query ? available?.[0]?._id : undefined;
  const latestScroll = useLatest(scrollIntoView);
  // While typing, bring the best match above the keyboard.
  useEffect(() => {
    if (!firstMatchId) return;
    const timer = setTimeout(() => {
      if (firstMatch.current) latestScroll.current(firstMatch.current);
    }, 50);
    return () => clearTimeout(timer);
  }, [firstMatchId, latestScroll]);

  // The bill gets shorter but keeps its scroll, so the remaining lines could sit hidden under the search box.
  const latestShowEnd = useLatest(scrollToShowEnd);
  const isSearching = useLatest(search.trim() !== '');
  useEffect(() => {
    if (!seenLines.removed || isSearching.current) return;
    const timer = setTimeout(() => {
      const box = billLinesBox.current;
      if (box) latestShowEnd.current(box, lastLineBox.current ?? box);
    }, 50);
    return () => clearTimeout(timer);
  }, [seenLines, isSearching, latestShowEnd]);

  const latestLinesRevealed = useLatest(onLinesRevealed);
  useEffect(() => {
    if (!revealLines) return;
    const timer = setTimeout(() => {
      if (billLinesBox.current) latestScroll.current(billLinesBox.current, billLinesBox.current);
      latestLinesRevealed.current();
    }, 50);
    return () => clearTimeout(timer);
  }, [revealLines, latestScroll, latestLinesRevealed]);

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
    itemSearch.setValue('search', '');
    Keyboard.dismiss();
    void Haptics.selectionAsync();
  }

  const billLines = (
    <View key='bill' ref={billLinesBox} collapsable={false} className='gap-3.5 px-5'>
      <View className='flex-row items-center justify-between gap-2'>
        <Text variant='label'>On this bill</Text>
        {draft.lines.length > 0 && (
          <Text variant='hint'>Tap a line to change price</Text>
        )}
      </View>
      {draft.lines.length === 0 ? (
        <Text variant='hint'>
          {'Nothing on this bill yet. Add items from stock, a custom item or a\u00a0service.'}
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
                <RevealOnMount
                  reveal={line.key === addedKey}
                  scrollIntoView={scrollIntoView}
                  boxRef={
                    index === draft.lines.length - 1 ? lastLineBox : undefined
                  }
                >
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
                    itemSearch.setValue('search', line.name);
                  }}
                />
                </RevealOnMount>
              </Animated.View>
            </CollapsingRow>
          ))}
        </Card>
      )}
    </View>
  );
  const stockRows = (
    <View key='stock' className='gap-3.5 px-5'>
      {/* The search box already shows the words; no heading lifts the first match above the keyboard. */}
      {!query && (
        <Text variant='label' className='mt-1.5'>
          Add from stock
        </Text>
      )}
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
            <View
              key={item._id}
              ref={index === 0 ? firstMatch : undefined}
              collapsable={false}
            >
              {index > 0 && <Separator />}
              <StockRow item={item} onAdd={() => add(item)} />
            </View>
          ))}
        </Card>
      )}
    </View>
  );

  const chipRow = (
    <AddChipRow
      key='chips'
      openNewItem={openNewItem}
      openCustom={openCustom}
    />
  );

  return (
    <View className='gap-3.5'>
      {/* Keyed blocks move instead of mounting again, so the lines do not replay their added-line flash.
          While searching, matches come first so the best one shows above the keyboard. */}
      {query
        ? [stockRows, chipRow, billLines]
        : [chipRow, billLines, stockRows]}
    </View>
  );
}
