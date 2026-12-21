import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { withUniwind } from 'uniwind';
import Search from 'lucide-react-native/icons/search';
import X from 'lucide-react-native/icons/x';
import { dayLabel, groupBills, type BillRow } from '@/bills/days';
import { StatusBadge } from '@/bills/status';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import { money } from '@/format';
import { cn } from '@/lib/utils';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { ListRow } from '@/ui/list';
import { fabClearance, newBill, TabScreen } from '@/ui/tab-screen';

const List = withUniwind(FlashList) as typeof FlashList;

function Row({ item, searching }: { item: BillRow; searching: boolean }) {
  if (item.type === 'day') {
    return (
      <View className='flex-row items-center justify-between gap-2 pb-2.5 pt-5'>
        <Text variant='label' numberOfLines={1} className='shrink'>
          {dayLabel(item.id)}
        </Text>
        <Text variant='hint' numberOfLines={1}>
          {searching ? 'Day total ' : ''}
          {money(item.day.totalAmount)}
        </Text>
      </View>
    );
  }
  const { bill, first, last } = item;
  const count = bill.items.length;
  return (
    <Card
      className={cn(
        !first && 'rounded-t-none',
        !last && 'rounded-b-none border-b-0'
      )}
    >
      <ListRow
        title={
          bill.customerInfo?.companyName ||
          bill.customerInfo?.name ||
          'Customer unavailable'
        }
        subtitle={
          <View className='flex-row'>
            <Text variant='hint' numberOfLines={1} className='shrink'>
              {'#' +
                bill.invoiceNumber +
                ' · ' +
                count +
                (count === 1 ? ' item' : ' items')}
            </Text>
            {bill.status === 'Partially Paid' && (
              <>
                <Text variant='hint'>{' · '}</Text>
                <Text variant='hint' numberOfLines={1} className='text-orange'>
                  {money(bill.dueAmount) + ' due'}
                </Text>
              </>
            )}
          </View>
        }
        onPress={() => router.push(`/bills/${bill._id}`)}
        trailing={
          <View className='max-w-[48%] items-end gap-1'>
            <Text variant='amount' numberOfLines={1} adjustsFontSizeToFit>
              {money(bill.totalAmount)}
            </Text>
            <StatusBadge status={bill.status} />
          </View>
        }
      />
    </Card>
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
      <View className='gap-4 p-5 pb-0'>
        <Text variant='title'>Bills</Text>
        <Card className='flex-row items-center gap-3 rounded-[14px] px-3.5'>
          <Icon as={Search} size={22} className='text-muted-foreground' />
          <Input
            accessibilityLabel='Search bills'
            placeholder='Bill number, name or phone'
            value={text}
            onChangeText={setText}
            returnKeyType='search'
            autoCorrect={false}
            className='min-h-[50px] w-auto flex-1 border-0 bg-transparent px-1 text-base'
          />
          {pending && <ActivityIndicator colorClassName='accent-foreground' />}
          {!!text && (
            <Button
              variant='ghost'
              accessibilityLabel='Clear search'
              onPress={clear}
              hitSlop={10}
              className='min-h-0 px-0'
            >
              <Icon as={X} size={22} className='text-body' />
            </Button>
          )}
        </Card>
        {error && !query.isFetchNextPageError && (
          <ErrorCard error={error} retry={refetch} />
        )}
      </View>
      <List
        ref={list}
        data={error && !currentData ? [] : rows}
        keyExtractor={(row) => row.id}
        getItemType={(row) => row.type}
        maintainVisibleContentPosition={{ disabled: true }}
        keyboardDismissMode='on-drag'
        keyboardShouldPersistTaps='handled'
        contentContainerClassName={'px-5 ' + fabClearance}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        onRefresh={refetch}
        refreshing={!!currentData && isFetching && !isFetchingNextPage}
        renderItem={({ item }) => <Row item={item} searching={!!search} />}
        ListEmptyComponent={
          <View className='pt-4'>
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
          <View className='pt-3'>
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
