import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { Pressable, View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import Plus from 'lucide-react-native/icons/plus';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import type { Item } from '@/data/types';
import { money, unitLabel } from '@/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { CardRow } from '@/ui/card-row';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { SearchBox, useSearch } from '@/ui/search';
import { AddChipRow } from './add-chip-row';
import type { BillMode, CustomLine, Line } from './draft';
import { withUnit } from './line-edits';
import {
  countText,
  shortageText,
  stockCountText,
  Stepper,
  useStableCallback,
} from './parts';
import { stockRowControl, type StockRowControl } from './stock-row';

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

type StockRowActions = {
  onAdd: (item: Item) => void;
  onQuantity: (line: Line, quantity: number) => void;
  onOpen: (line: Line) => void;
  onRemove: (line: Line) => void;
};

const StockRow = memo(function StockRow({
  item,
  control,
  line,
  shortage,
  onAdd,
  onQuantity,
  onOpen,
  onRemove,
}: {
  item: Item;
  shortage: string | null;
} & StockRowControl &
  StockRowActions) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={() => (line ? onOpen(line) : onAdd(item))}
      android_ripple={{ color: '#80808033' }}
      className='bg-card gap-1 px-4 py-3'
    >
      <View className='flex-row items-center gap-3'>
        <Text variant='label' className='flex-1'>
          {item.name}
        </Text>
        {/* As wide and tall as the stepper, so the name never wraps again and the row keeps its height on Add. */}
        <View className='-my-2 min-h-12 min-w-[124px] items-end justify-center'>
          {control === 'add' && (
            <Button
              variant='secondary'
              size='sm'
              className='min-h-12 px-3.5'
              accessibilityLabel={'Add ' + item.name}
              onPress={() => onAdd(item)}
            >
              <Icon as={Plus} size={22} />
              <Text>Add</Text>
            </Button>
          )}
          {control === 'stepper' && (
            <Stepper
              label={item.name}
              value={line.quantity}
              onChange={(quantity) => onQuantity(line, quantity)}
              onRemove={() => onRemove(line)}
            />
          )}
          {control === 'quantity' && (
            <Button
              variant='secondary'
              size='sm'
              className='min-h-12 px-3.5'
              accessibilityLabel={`Change ${item.name}, ${quantityText(line)}`}
              onPress={() => onOpen(line)}
            >
              <Text>{quantityText(line)}</Text>
            </Button>
          )}
        </View>
      </View>
      <Text variant='hint'>
        {money(line ? line.price / 100 : item.sellingPrice) + ' · '}
        <Text
          variant='hint'
          className={cn(
            shortage ? 'text-amber' : item.quantity < 0 && 'text-red'
          )}
        >
          {shortage ?? stockLabel(item)}
        </Text>
      </Text>
    </Pressable>
  );
});

function quantityText(line: Line) {
  return withUnit(countText(line.quantity), unitLabel(line.units));
}

/** The stock picker of step 1. Items already on the bill keep their place and show their quantity. */
export function StockView({
  lines,
  mode,
  initialSearch,
  autoFocus,
  roomBelow,
  openNewItem,
  openCustom,
  ...actions
}: {
  lines: Line[];
  mode: BillMode;
  initialSearch: string;
  autoFocus: boolean;
  /** Height of the notice bar over the list's end, so the last row can scroll clear of it. */
  roomBelow: number;
  openNewItem: () => void;
  openCustom: (kind: CustomLine['kind']) => void;
} & StockRowActions) {
  const search = useSearch(initialSearch);
  // A cleared box ends the search at once, without waiting for the typing pause.
  const query = search.text.trim() ? search.search : '';
  const stock = api.useInventoryQuery({
    page: 1,
    limit: 30,
    ...(query ? { search: query } : {}),
  });
  useReloadOnReturn(stock.refetch);
  const { currentData } = stock;
  const items = useMemo(
    () =>
      [...(currentData?.items ?? [])].sort(
        (a, b) => matchRank(a.name, query) - matchRank(b.name, query)
      ),
    [currentData, query]
  );
  const isLoading = stock.isFetching && !currentData;
  const list = useRef<FlashListRef<Item>>(null);
  // A new search starts at its first match, not at the old scroll position.
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [query]);
  const onAdd = useStableCallback(actions.onAdd);
  const onQuantity = useStableCallback(actions.onQuantity);
  const onOpen = useStableCallback(actions.onOpen);
  const onRemove = useStableCallback(actions.onRemove);
  const renderItem = useCallback(
    ({ item, index }: { item: Item; index: number }) => {
      const row = stockRowControl(item._id, lines);
      return (
        <View className='px-5'>
          <CardRow first={index === 0} last={index === items.length - 1}>
            {index > 0 && <Separator />}
            <StockRow
              item={item}
              {...row}
              shortage={row.line ? shortageText(row.line, mode) : null}
              onAdd={onAdd}
              onQuantity={onQuantity}
              onOpen={onOpen}
              onRemove={onRemove}
            />
          </CardRow>
        </View>
      );
    },
    [items.length, lines, mode, onAdd, onQuantity, onOpen, onRemove]
  );

  return (
    <View className='flex-1'>
      <FlashList
        ref={list}
        data={items}
        keyExtractor={(item) => item._id}
        renderItem={renderItem}
        maintainVisibleContentPosition={{ disabled: true }}
        keyboardDismissMode='on-drag'
        keyboardShouldPersistTaps='handled'
        contentContainerStyle={{ paddingBottom: 20 + roomBelow }}
        ListHeaderComponent={
          <View className='gap-3.5 pb-3 pt-5'>
            <View className='px-5'>
              <SearchBox
                label='Search stock'
                placeholder='Find or add an item'
                search={search}
                busy={search.typing || isLoading}
                autoFocus={autoFocus}
              />
            </View>
            {!query && (
              <AddChipRow openNewItem={openNewItem} openCustom={openCustom} />
            )}
            {!query && (
              <Text variant='label' className='mt-1.5 px-5'>
                Add from stock
              </Text>
            )}
            {stock.error && (
              <View className='px-5'>
                <ErrorCard
                  error={stock.error}
                  retry={stock.refetch}
                  isRetrying={stock.isFetching}
                />
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          <View className='px-5'>
            {isLoading ? (
              <SkeletonRows />
            ) : !currentData ? null : query ? (
              <EmptyState
                message={`No stock item matches “${query}”.`}
                label='New item to stock'
                onPress={openNewItem}
              />
            ) : (
              <Text variant='hint'>No items in stock yet.</Text>
            )}
          </View>
        }
      />
    </View>
  );
}
