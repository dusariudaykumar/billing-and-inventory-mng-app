import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { withUniwind } from 'uniwind';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Search from 'lucide-react-native/icons/search';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import X from 'lucide-react-native/icons/x';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { useSession } from '@/data/session';
import type { Item } from '@/data/types';
import { ItemSheet } from '@/forms/item-sheet';
import { pricePer, quantity, unitLabel } from '@/format';
import { cn } from '@/lib/utils';
import { useStock } from '@/stock/inventory';
import { useReloadOnReturn } from '@/data/reload-on-return';
import { LowBadge } from '@/stock/low-badge';
import { lowThreshold, roundQuantity } from '@/stock/quantity';
import { runningLowText } from '@/stock/stock-words';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { fabClearance, TabScreen } from '@/ui/tab-screen';
import { useToastAfterSheet } from '@/ui/toaster';

const List = withUniwind(FlashList) as typeof FlashList;

function isLow(item: Item) {
  return roundQuantity(item.quantity) < lowThreshold;
}

/** The name beside the stock; the price on a full-width line under them, so neither is cut. */
function StockRow({ item }: { item: Item }) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={() => router.push('/stock/' + item._id)}
      android_ripple={{ color: '#80808033' }}
      className='bg-card min-h-[66px] gap-0.5 px-4 py-3'
    >
      <View className='flex-row items-start gap-3'>
        <Text variant='label' className='min-w-0 flex-1'>
          {item.name}
        </Text>
        {isLow(item) ? (
          <LowBadge value={item.quantity} units={item.units} />
        ) : (
          <Text variant='amount' className='shrink-0'>
            {quantity(item.quantity)}{' '}
            <Text variant='hint'>{unitLabel(item.units)}</Text>
          </Text>
        )}
      </View>
      <Text variant='hint'>{pricePer(item.sellingPrice, item.units)}</Text>
    </Pressable>
  );
}

export default function Stock() {
  const [open, setOpen] = useState(false);
  const toastAfterSheet = useToastAfterSheet(open);
  const [search, setSearch] = useState('');
  const { filter } = useLocalSearchParams<{ filter?: string }>();
  const lowOnly = filter === 'low';
  function setLowOnly(next: boolean) {
    router.setParams({ filter: next ? 'low' : 'all' });
  }
  // Home's "All stock" opens the low filter; a search typed earlier would hide its rows.
  const [shownFilter, setShownFilter] = useState(filter);
  if (filter !== shownFilter) {
    setShownFilter(filter);
    if (lowOnly) setSearch('');
  }
  const { items, loading, refreshing, error, refresh } = useStock();
  useFocusEffect(refresh);
  const storeId = useSession()?.store?._id;
  // The low filter and search belong to the store they were set in.
  const [searchStore, setSearchStore] = useState(storeId);
  if (storeId !== searchStore) {
    setSearchStore(storeId);
    setSearch('');
  }
  const filterStore = useRef(storeId);
  useEffect(() => {
    if (filterStore.current === storeId) return;
    filterStore.current = storeId;
    router.setParams({ filter: 'all' });
  }, [storeId]);
  useReloadOnReturn(refresh);
  const low = useMemo(() => items.filter(isLow), [items]);
  const term = search.trim().toLowerCase();
  const rows = useMemo(() => {
    const list = lowOnly ? low : items;
    if (!term) return list;
    return list.filter(
      (item) =>
        item.name.toLowerCase().includes(term) ||
        item.sellingPrice === Number(term)
    );
  }, [items, low, lowOnly, term]);
  const noItems = !loading && !error && items.length === 0;

  function addItem() {
    setOpen(true);
  }

  return (
    <TabScreen label='Add item' onPress={addItem}>
      <View className='gap-3 px-5 pt-5 pb-3'>
        <Text variant='title'>Stock</Text>
        <View className='border-input bg-card flex-row items-center gap-2 rounded-[14px] border pl-3.5'>
          <Icon as={Search} size={20} className='text-muted-foreground' />
          <Input
            accessibilityLabel='Search stock'
            placeholder='Search stock'
            value={search}
            onChangeText={setSearch}
            returnKeyType='search'
            className='min-h-12 flex-1 rounded-none border-0 bg-transparent px-0'
          />
          {!!search && (
            <Button
              variant='ghost'
              size='icon'
              accessibilityLabel='Clear search'
              className='border-0 bg-transparent'
              onPress={() => setSearch('')}
            >
              <Icon as={X} size={20} />
            </Button>
          )}
        </View>
        {!noItems && (lowOnly || low.length > 0) && (
          <Pressable
            accessibilityRole='button'
            onPress={() => setLowOnly(!lowOnly)}
            className='bg-cream min-h-12 flex-row items-center gap-2 rounded-[14px] px-3 py-2.5'
          >
            <Icon as={TriangleAlert} size={18} className='text-amber' />
            <Text variant='hint' className='text-amber flex-1'>
              {loading
                ? 'Running\u00A0low'
                : runningLowText(
                    low.length,
                    lowOnly && term ? rows.length : undefined
                  )}
            </Text>
            <Text variant='label' className='text-amber text-sm'>
              {lowOnly ? 'Show all' : 'Show'}
            </Text>
            <Icon as={ChevronRight} size={16} className='text-amber' />
          </Pressable>
        )}
        {error && <ErrorCard error={error} retry={refresh} />}
      </View>
      <List
        key={JSON.stringify([lowOnly, term])}
        data={rows}
        keyboardShouldPersistTaps='handled'
        keyboardDismissMode='on-drag'
        maintainVisibleContentPosition={{ disabled: true }}
        keyExtractor={(item) => item._id}
        onRefresh={refresh}
        refreshing={refreshing && !loading}
        contentContainerClassName={'px-5 ' + fabClearance}
        ListFooterComponent={loading && !error ? <SkeletonRows /> : null}
        ListEmptyComponent={
          !loading && !error ? (
            <EmptyState
              message={
                noItems
                  ? 'No items in stock yet.'
                  : term
                    ? 'No matching items.'
                    : 'No items are running low.'
              }
              label={noItems ? 'Add item' : term ? 'Clear search' : 'Show all'}
              onPress={
                noItems
                  ? addItem
                  : term
                    ? () => setSearch('')
                    : () => setLowOnly(false)
              }
            />
          ) : null
        }
        ItemSeparatorComponent={Separator}
        renderItem={({ item, index }) => (
          <View
            className={cn(
              'overflow-hidden',
              index === 0 && 'rounded-t-[18px]',
              index === rows.length - 1 && 'rounded-b-[18px]'
            )}
          >
            <StockRow item={item} />
          </View>
        )}
      />
      <ItemSheet
        open={open}
        onClose={() => setOpen(false)}
        onSaved={() => toastAfterSheet('Item saved.')}
      />
    </TabScreen>
  );
}
