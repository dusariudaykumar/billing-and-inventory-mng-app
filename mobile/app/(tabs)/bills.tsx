import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import Search from 'lucide-react-native/icons/search';
import X from 'lucide-react-native/icons/x';
import { dayLabel, groupBills, type BillRow } from '@/bills/days';
import { BillStatus } from '@/bills/status';
import { api } from '@/data/api';
import { money } from '@/format';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { ListRow } from '@/ui/list';
import { newBill, TabScreen } from '@/ui/tab-screen';
import { color, ui } from '@/ui/theme';

function Row({ item, searching }: { item: BillRow; searching: boolean }) {
  if (item.type === 'day') {
    return (
      <View style={[ui.spread, { paddingTop: 20, paddingBottom: 10 }]}>
        <Text numberOfLines={1} style={[ui.label, { flexShrink: 1 }]}>
          {dayLabel(item.id)}
        </Text>
        <Text style={ui.hint} numberOfLines={1}>
          {searching ? 'Day total ' : ''}
          {money(item.day.totalAmount)}
        </Text>
      </View>
    );
  }
  const { bill, first, last } = item;
  const count = bill.items.length;
  return (
    <View
      style={[
        ui.card,
        !first && { borderTopLeftRadius: 0, borderTopRightRadius: 0 },
        !last && {
          borderBottomLeftRadius: 0,
          borderBottomRightRadius: 0,
          borderBottomWidth: 0,
        },
      ]}
    >
      <ListRow
        title={
          bill.customerInfo?.companyName ||
          bill.customerInfo?.name ||
          'Customer unavailable'
        }
        subtitle={
          '#' +
          bill.invoiceNumber +
          ' · ' +
          count +
          (count === 1 ? ' item' : ' items')
        }
        onPress={() => router.push(`/bills/${bill._id}`)}
        trailing={
          <View style={{ alignItems: 'flex-end', gap: 4, maxWidth: '48%' }}>
            <Text style={ui.amount} numberOfLines={1} adjustsFontSizeToFit>
              {money(bill.totalAmount)}
            </Text>
            <BillStatus status={bill.status} />
          </View>
        }
      />
    </View>
  );
}

export default function Bills() {
  const list = useRef<FlashListRef<BillRow>>(null);
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const input = text.trim().replace(/^#/, '');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(input), input ? 250 : 0);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [search]);

  const query = api.useBillPagesInfiniteQuery({ search });
  const {
    data,
    currentData,
    isFetching,
    isFetchingNextPage,
    error: requestError,
    refetch,
    fetchNextPage,
  } = query;
  const { rows, error: totalError } = useMemo(
    () => groupBills(data?.pages ?? []),
    [data]
  );
  const error = requestError ?? totalError;
  const pending = search !== input || (isFetching && !currentData);
  const clear = () => setText('');

  function loadMore() {
    if (!pending && !isFetching && query.hasNextPage && !error) {
      fetchNextPage();
    }
  }

  return (
    <TabScreen label='New bill' onPress={newBill}>
      <View style={[ui.content, { paddingBottom: 0 }]}>
        <Text style={ui.title}>Bills</Text>
        <View
          style={[ui.row, ui.card, { borderRadius: 14, paddingHorizontal: 14 }]}
        >
          <Search color={color.subtle} size={22} />
          <TextInput
            accessibilityLabel='Search bills'
            placeholder='Bill number, name or phone'
            placeholderTextColor={color.subtle}
            value={text}
            onChangeText={setText}
            returnKeyType='search'
            autoCorrect={false}
            style={[ui.body, { flex: 1, minHeight: 50, color: color.ink }]}
          />
          {pending && <ActivityIndicator color={color.ink} />}
          {!!text && (
            <Pressable
              accessibilityRole='button'
              accessibilityLabel='Clear search'
              onPress={clear}
              hitSlop={10}
            >
              <X size={22} color={color.text} />
            </Pressable>
          )}
        </View>
        {error && !query.isFetchNextPageError && (
          <ErrorCard error={error} retry={refetch} />
        )}
      </View>
      <FlashList
        ref={list}
        data={error && !currentData ? [] : rows}
        keyExtractor={(row) => row.id}
        getItemType={(row) => row.type}
        maintainVisibleContentPosition={{ disabled: true }}
        keyboardDismissMode='on-drag'
        keyboardShouldPersistTaps='handled'
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 100 }}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        onRefresh={refetch}
        refreshing={!!currentData && isFetching && !isFetchingNextPage}
        renderItem={({ item }) => <Row item={item} searching={!!search} />}
        ListEmptyComponent={
          <View style={{ paddingTop: 16 }}>
            {pending || query.isLoading ? (
              <SkeletonRows />
            ) : (
              !error && (
                <EmptyState
                  message={
                    search ? 'No bills match your search.' : 'No bills yet.'
                  }
                  label={search ? 'Clear search' : 'New bill'}
                  onPress={search ? clear : newBill}
                />
              )
            )}
          </View>
        }
        ListFooterComponent={
          <View style={{ paddingTop: 12 }}>
            {isFetchingNextPage && <SkeletonRows count={1} />}
            {error && query.isFetchNextPageError && (
              <ErrorCard error={error} retry={fetchNextPage} />
            )}
          </View>
        }
      />
    </TabScreen>
  );
}
