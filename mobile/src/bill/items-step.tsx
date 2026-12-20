import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import * as Haptics from 'expo-haptics';
import Search from 'lucide-react-native/icons/search';
import Plus from 'lucide-react-native/icons/plus';
import Wrench from 'lucide-react-native/icons/wrench';
import Pencil from 'lucide-react-native/icons/pencil';
import Trash2 from 'lucide-react-native/icons/trash-2';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { api } from '@/data/api';
import type { Item } from '@/data/types';
import { money } from '@/format';
import { Button, Field } from '@/ui/controls';
import {
  EmptyState,
  ErrorCard,
  SkeletonRows,
  useSnackbar,
} from '@/ui/feedback';
import { Divider, ListRow } from '@/ui/list';
import { color, motion, ui } from '@/ui/theme';
import {
  addStockItem,
  changeLine,
  isKg,
  lineAmount,
  stockAfter,
  type BillMode,
  type Draft,
  type Line,
} from './draft';
import { Chip, countText, rateText, Stepper, useDebounced } from './parts';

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
  const flash = useSharedValue(1);
  useEffect(() => {
    flash.value = withTiming(0, { duration: motion.flash });
  }, [flash]);
  const highlight = useAnimatedStyle(() => ({
    backgroundColor:
      flash.value > 0.01
        ? `rgba(255, 216, 74, ${flash.value * 0.45})`
        : color.white,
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
          style={{
            backgroundColor: color.red,
            justifyContent: 'center',
            paddingHorizontal: 24,
            flex: 1,
            alignItems: 'flex-end',
          }}
        >
          <Trash2 size={22} color={color.white} />
        </View>
      )}
    >
      <Animated.View style={highlight}>
        <Pressable
          accessibilityRole='button'
          accessibilityHint='Change price or quantity'
          onPress={onOpen}
          android_ripple={{ color: color.line }}
          style={[ui.row, { padding: 16, alignItems: 'flex-start' }]}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <View style={[ui.row, { gap: 8, flexWrap: 'wrap' }]}>
              <Text style={[ui.label, { flexShrink: 1 }]}>{line.name}</Text>
              {line.kind === 'service' && <Chip label='Service' />}
            </View>
            <View style={[ui.row, { gap: 6 }]}>
              <Text style={ui.hint}>{rateText(line)} =</Text>
              <Text style={[ui.hint, { color: color.ink, fontWeight: '700' }]}>
                {money(lineAmount(line) / 100)}
              </Text>
              <Pencil size={15} color={color.blue} />
            </View>
            {short && line.kind === 'stock' && (
              <View style={[ui.row, { gap: 6, alignItems: 'flex-start' }]}>
                <TriangleAlert
                  size={15}
                  color={color.amber}
                  style={{ marginTop: 2 }}
                />
                <Text style={[ui.hint, { color: color.amber, flex: 1 }]}>
                  Stock shows {countText(line.stock!.quantity)}. It will show{' '}
                  {countText(after!)}.
                </Text>
              </View>
            )}
            {line.kind === 'stock' && line.removedFromStock && (
              <View style={{ gap: 8 }}>
                <Text style={[ui.hint, { color: color.red }]}>
                  {line.removedFromStock}
                </Text>
                <View style={[ui.row, { gap: 8 }]}>
                  <Button
                    variant='danger'
                    label='Remove'
                    onPress={onRemove}
                    style={{ minHeight: 44, flex: 1 }}
                  />
                  <Button
                    variant='secondary'
                    label='Replace'
                    onPress={onReplace}
                    style={{ minHeight: 44, flex: 1 }}
                  />
                </View>
              </View>
            )}
          </View>
          {isKg(line.units) ? (
            <Text style={[ui.label, { paddingTop: 2 }]}>
              {countText(line.quantity)} KG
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
  openLine,
  openService,
  openNewItem,
}: {
  draft: Draft;
  mode: BillMode;
  update: (change: (draft: Draft) => Draft) => void;
  openLine: (line: Line) => void;
  openService: () => void;
  openNewItem: () => void;
}) {
  const [search, setSearch] = useState('');
  const query = useDebounced(search.trim());
  const stock = api.useInventoryQuery({
    page: 1,
    limit: 30,
    ...(query ? { search: query } : {}),
  });
  const notify = useSnackbar();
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

  function remove(line: Line) {
    let index = -1;
    update((current) => {
      index = current.lines.findIndex(
        (candidate) => candidate.key === line.key
      );
      return {
        ...current,
        lines: current.lines.filter((candidate) => candidate.key !== line.key),
      };
    });
    notify({
      message: 'Removed ' + line.name,
      action: {
        label: 'Undo',
        onPress: () =>
          update((current) => {
            const lines = [...current.lines];
            lines.splice(Math.min(index, lines.length), 0, line);
            return { ...current, lines };
          }),
      },
    });
  }

  function add(item: Item) {
    update((current) => ({
      ...current,
      lines: addStockItem(current.lines, item),
    }));
    setSearch('');
    void Haptics.selectionAsync();
  }

  const billLines = (
    <>
      <View style={ui.spread}>
        <Text style={ui.label}>On this bill</Text>
        {draft.lines.length > 0 && (
          <Text style={ui.hint}>Tap a line to change price</Text>
        )}
      </View>
      {draft.lines.length === 0 ? (
        <Text style={ui.hint}>
          Nothing on this bill yet. Add items from stock, or add a service.
        </Text>
      ) : (
        <View style={ui.card}>
          {draft.lines.map((line, index) => (
            <Animated.View
              key={line.key}
              entering={FadeIn.duration(motion.insert)}
            >
              {index > 0 && <Divider />}
              <LineRow
                line={line}
                mode={mode}
                onOpen={() => openLine(line)}
                onQuantity={(quantity) =>
                  setLine(line.key, (current) =>
                    changeLine(current, { quantity })
                  )
                }
                onRemove={() => remove(line)}
                onReplace={() => {
                  remove(line);
                  setSearch(line.name);
                }}
              />
            </Animated.View>
          ))}
        </View>
      )}
      {short && (
        <Text style={ui.hint}>
          Nothing stops the bill. Fix the count later from the Stock tab if you
          want.
        </Text>
      )}
    </>
  );
  const stockRows = (
    <>
      <Text style={[ui.label, { marginTop: 6 }]}>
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
          <Text style={ui.hint}>Every stock item is already on this bill.</Text>
        ))}
      {available && available.length > 0 && (
        <View style={ui.card}>
          {available.map((item, index) => {
            return (
              <View key={item._id}>
                {index > 0 && <Divider />}
                <ListRow
                  title={item.name}
                  subtitle={`${money(item.sellingPrice)} · ${stockLabel(item)}`}
                  onPress={() => add(item)}
                  trailing={
                    <Button
                      variant='secondary'
                      icon={Plus}
                      label='Add'
                      onPress={() => add(item)}
                      style={{ minHeight: 44, paddingHorizontal: 14 }}
                    />
                  }
                />
              </View>
            );
          })}
        </View>
      )}
    </>
  );

  return (
    <View style={{ gap: 14 }}>
      <Field
        label='Search stock'
        placeholder='Search stock, or type a new item'
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        returnKeyType='search'
        suffix={<Search size={20} color={color.subtle} />}
      />
      <View style={[ui.row, { gap: 8 }]}>
        <Button
          variant='secondary'
          icon={Plus}
          label='New item to stock'
          onPress={openNewItem}
          style={{ flex: 1.4, minHeight: 46 }}
        />
        <Button
          variant='secondary'
          icon={Wrench}
          label='Service'
          onPress={openService}
          style={{ flex: 1, minHeight: 46 }}
        />
      </View>
      {query ? stockRows : billLines}
      {query ? billLines : stockRows}
    </View>
  );
}
