import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import Search from 'lucide-react-native/icons/search';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import X from 'lucide-react-native/icons/x';
import type { Item } from '@/data/types';
import { ItemSheet } from '@/forms/item-sheet';
import { money } from '@/format';
import { lowThreshold, useStock } from '@/stock/inventory';
import { stockQuantity, stockUnit } from '@/stock/quantity';
import { LowBadge } from '@/stock/low-badge';
import {
  EmptyState,
  ErrorCard,
  SkeletonRows,
  useSnackbar,
} from '@/ui/feedback';
import { Divider, ListRow } from '@/ui/list';
import { TabScreen } from '@/ui/tab-screen';
import { color, ui } from '@/ui/theme';

function StockRow({ item }: { item: Item }) {
  const unit = stockUnit(item.units);
  return (
    <ListRow
      onPress={() => router.push('/stock/' + item._id)}
      title={item.name}
      subtitle={
        money(item.sellingPrice) + (unit === 'pcs' ? ' each' : ' / ' + unit)
      }
      trailing={
        stockQuantity(item.quantity) < lowThreshold ? (
          <LowBadge quantity={item.quantity} units={unit} />
        ) : (
          <Text style={ui.amount}>
            {stockQuantity(item.quantity)} <Text style={ui.hint}>{unit}</Text>
          </Text>
        )
      }
    />
  );
}

export default function Stock() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const { filter } = useLocalSearchParams<{ filter?: string }>();
  const notify = useSnackbar();
  const { items, loading, refreshing, error, refresh } = useStock();
  useFocusEffect(refresh);
  useEffect(() => {
    if (filter === 'low') {
      setLowOnly(true);
      setSearch('');
      router.setParams({ filter: '' });
    }
  }, [filter]);
  const low = useMemo(
    () => items.filter((item) => stockQuantity(item.quantity) < lowThreshold),
    [items]
  );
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

  function addItem() {
    setOpen(true);
  }

  return (
    <TabScreen label='Add item' onPress={addItem}>
      <View style={[ui.content, { gap: 12, paddingBottom: 12 }]}>
        <Text style={ui.title}>Stock</Text>
        <View
          style={[ui.card, ui.row, { paddingHorizontal: 14, borderRadius: 14 }]}
        >
          <Search size={20} color={color.subtle} />
          <TextInput
            accessibilityLabel='Search stock'
            placeholder='Search stock'
            placeholderTextColor={color.subtle}
            value={search}
            onChangeText={setSearch}
            returnKeyType='search'
            style={[ui.body, { flex: 1, minHeight: 48 }]}
          />
          {!!search && (
            <Pressable
              accessibilityRole='button'
              accessibilityLabel='Clear search'
              hitSlop={12}
              onPress={() => setSearch('')}
            >
              <X color={color.ink} size={20} />
            </Pressable>
          )}
        </View>
        {(lowOnly || low.length > 0) && (
          <Pressable
            accessibilityRole='button'
            onPress={() => setLowOnly(!lowOnly)}
            style={[
              ui.row,
              {
                gap: 8,
                paddingHorizontal: 12,
                backgroundColor: color.cream,
                borderRadius: 14,
                minHeight: 46,
              },
            ]}
          >
            <TriangleAlert size={18} color={color.amber} />
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[ui.hint, { flex: 1, color: color.amber }]}
            >
              {loading
                ? 'Running low'
                : low.length === 1
                ? '1 item is running low'
                : low.length + ' items are running low'}
            </Text>
            <Text style={[ui.label, { fontSize: 14, color: color.amber }]}>
              {lowOnly ? 'Show all' : 'Show'}
            </Text>
            <ChevronRight size={16} color={color.amber} />
          </Pressable>
        )}
        {error && <ErrorCard error={error} retry={refresh} />}
      </View>
      <FlashList
        key={JSON.stringify([lowOnly, term])}
        data={rows}
        keyboardShouldPersistTaps='handled'
        keyboardDismissMode='on-drag'
        maintainVisibleContentPosition={{ disabled: true }}
        keyExtractor={(item) => item._id}
        onRefresh={refresh}
        refreshing={refreshing && !loading}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 100 }}
        ListFooterComponent={loading && !error ? <SkeletonRows /> : null}
        ListEmptyComponent={
          !loading && !error ? (
            <EmptyState
              message={
                term
                  ? 'No matching items.'
                  : lowOnly
                  ? 'No items are running low.'
                  : 'No items in stock yet.'
              }
              label={term ? 'Clear search' : lowOnly ? 'Show all' : 'Add item'}
              onPress={
                term
                  ? () => setSearch('')
                  : lowOnly
                  ? () => setLowOnly(false)
                  : addItem
              }
            />
          ) : null
        }
        ItemSeparatorComponent={Divider}
        renderItem={({ item, index }) => (
          <View
            style={{
              overflow: 'hidden',
              borderTopLeftRadius: index === 0 ? 18 : 0,
              borderTopRightRadius: index === 0 ? 18 : 0,
              borderBottomLeftRadius: index === rows.length - 1 ? 18 : 0,
              borderBottomRightRadius: index === rows.length - 1 ? 18 : 0,
            }}
          >
            <StockRow item={item} />
          </View>
        )}
      />
      <ItemSheet
        open={open}
        onClose={() => setOpen(false)}
        onSaved={(item) => notify({ message: item.name + ' saved.' })}
      />
    </TabScreen>
  );
}
