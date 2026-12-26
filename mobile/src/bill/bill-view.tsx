import { memo, useEffect } from 'react';
import { Pressable, View, type ViewProps } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useCSSVariable } from 'uniwind';
import Pencil from 'lucide-react-native/icons/pencil';
import Trash2 from 'lucide-react-native/icons/trash-2';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import type { Item } from '@/data/types';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { SearchBox, type useSearch } from '@/ui/search';
import { billItems, stockLimit } from './stock-row';
import { StockView } from './stock-view';
import { money, unitLabel } from '@/format';
import { isPieces } from '@/stock/quantity';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { CardRow } from '@/ui/card-row';
import { motion } from '@/ui/motion';
import { AddChipRow } from './add-chip-row';
import {
  lineAmount,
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
  shortageText,
  Stepper,
  useStableCallback,
} from './parts';
import { withUnit } from './line-edits';

type LineRowActions = {
  onOpen: (line: Line) => void;
  onQuantity: (line: Line, quantity: number) => void;
  onRemove: (line: Line) => void;
  onReplace: (line: Line) => void;
  /** The removed line has finished sliding away. */
  onGone: (line: Line) => void;
};

// Memoized with unchanging callbacks, so a quantity tap re-renders only its own line.
const LineRow = memo(function LineRow({
  line,
  shortage,
  isNew,
  isFirst,
  isLeaving,
  onOpen,
  onQuantity,
  onRemove,
  onReplace,
  onGone,
}: {
  line: Line;
  shortage: string | null;
  isNew: boolean;
  isFirst: boolean;
  isLeaving: boolean;
} & LineRowActions) {
  const [card, cream] = useCSSVariable(['--color-card', '--color-cream']);
  const flash = useSharedValue(isNew ? 1 : 0);
  useEffect(() => {
    if (!isNew) return;
    flash.value = 1;
    flash.value = withTiming(0, { duration: motion.flash });
  }, [flash, isNew]);
  // Opaque colours: a see-through highlight let the red remove action behind the row show.
  const highlight = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      flash.value,
      [0, 1],
      [String(card), String(cream)]
    ),
  }));
  return (
    <CollapsingRow leaving={isLeaving} onGone={() => onGone(line)}>
      {!isFirst && <Separator />}
      <ReanimatedSwipeable
        friction={1.5}
        rightThreshold={80}
        overshootRight={false}
        onSwipeableOpen={() => onRemove(line)}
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
            onPress={() => onOpen(line)}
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
                    onChange={(quantity) => onQuantity(line, quantity)}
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
            {shortage && (
              <View className='flex-row items-start gap-1.5'>
                <Icon
                  as={TriangleAlert}
                  size={15}
                  className='text-amber mt-0.5'
                />
                <Text variant='hint' className='text-amber flex-1'>
                  {shortage}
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
                    onPress={() => onRemove(line)}
                  >
                    <Text>Remove</Text>
                  </Button>
                  <Button
                    variant='secondary'
                    size='sm'
                    className='flex-1'
                    onPress={() => onReplace(line)}
                  >
                    <Text>Replace</Text>
                  </Button>
                </View>
              </View>
            )}
          </Pressable>
        </Animated.View>
      </ReanimatedSwipeable>
    </CollapsingRow>
  );
});

// Android redraws every mounted row on each scrolled frame, which makes a long bill scroll slowly.
// Off-screen rows are left out only when every view from the ScrollView down to the rows asks for it.
function OnlyVisibleDrawn(props: ViewProps) {
  return <View removeClippedSubviews collapsable={false} {...props} />;
}

export function BillView({
  draft,
  mode,
  search,
  seenLines,
  leaving,
  onAdd,
  openNewItem,
  openCustom,
  ...actions
}: {
  draft: Draft;
  mode: BillMode;
  search: ReturnType<typeof useSearch>;
  seenLines: ReadonlySet<string>;
  leaving: ReadonlySet<string>;
  onAdd: (item: Item) => void;
  openNewItem: () => void;
  openCustom: (kind: CustomLine['kind']) => void;
} & LineRowActions) {
  const searching = !!search.text.trim();
  const query = searching ? search.search : '';
  const stock = api.useInventoryQuery({
    page: 1,
    limit: stockLimit(draft.lines.length),
    ...(query ? { search: query } : {}),
  });
  useReloadOnReturn(stock.refetch);
  const loading =
    (searching && search.typing) || (stock.isFetching && !stock.currentData);
  const items = stock.currentData?.items ?? [];
  const { available, visibleLines } = billItems(draft.lines, items, query);
  const hasLines = visibleLines.length > 0;

  function stockContent() {
    if (loading) return <SkeletonRows count={1} />;
    if (stock.error) {
      return (
        <ErrorCard
          error={stock.error}
          retry={stock.refetch}
          isRetrying={stock.isFetching}
        />
      );
    }
    if (!items.length) {
      return query ? (
        <EmptyState
          message={`No stock item matches “${query}”.`}
          label='New item to stock'
          onPress={openNewItem}
        />
      ) : (
        <Text variant='hint'>No items in stock yet.</Text>
      );
    }
    if (!available.length) return null;
    return <StockView items={available} onAdd={onAdd} />;
  }
  const results = stockContent();
  const stockList = results && (
    <OnlyVisibleDrawn className='gap-3.5 px-5'>
      {!searching && <Text variant='label'>Add from stock</Text>}
      {results}
    </OnlyVisibleDrawn>
  );
  return (
    <OnlyVisibleDrawn className={searching ? 'gap-2.5' : 'gap-3.5'}>
      <View className='px-5'>
        <SearchBox
          label='Search stock'
          placeholder='Find or add an item'
          search={search}
          busy={loading}
          selectTextOnFocus
        />
      </View>
      {!searching && (
        <AddChipRow openNewItem={openNewItem} openCustom={openCustom} />
      )}
      {searching && stockList}
      {hasLines && (
        <OnlyVisibleDrawn className='gap-2.5 px-5'>
          <Text variant='label'>On this bill</Text>
          <BillLines
            lines={visibleLines}
            mode={mode}
            seenLines={seenLines}
            leaving={leaving}
            {...actions}
          />
        </OnlyVisibleDrawn>
      )}
      {!searching && stockList}
    </OnlyVisibleDrawn>
  );
}

export function BillLines({
  lines,
  mode,
  seenLines,
  leaving,
  ...actions
}: {
  lines: Line[];
  mode: BillMode;
  seenLines?: ReadonlySet<string>;
  leaving?: ReadonlySet<string>;
} & LineRowActions) {
  const onOpen = useStableCallback(actions.onOpen);
  const onQuantity = useStableCallback(actions.onQuantity);
  const onRemove = useStableCallback(actions.onRemove);
  const onReplace = useStableCallback(actions.onReplace);
  const onGone = useStableCallback(actions.onGone);
  return (
    <OnlyVisibleDrawn>
      {lines.map((line, index) => (
        <CardRow
          key={line.key}
          first={index === 0}
          last={index === lines.length - 1}
        >
          <LineRow
            line={line}
            shortage={shortageText(line, mode)}
            isNew={!!seenLines && !seenLines.has(line.key)}
            isFirst={index === 0}
            isLeaving={leaving?.has(line.key) ?? false}
            onOpen={onOpen}
            onQuantity={onQuantity}
            onRemove={onRemove}
            onReplace={onReplace}
            onGone={onGone}
          />
        </CardRow>
      ))}
    </OnlyVisibleDrawn>
  );
}
