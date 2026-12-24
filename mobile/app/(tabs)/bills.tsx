import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { withUniwind } from 'uniwind';
import Search from 'lucide-react-native/icons/search';
import X from 'lucide-react-native/icons/x';
import { BillCard, DayHeader } from '@/bills/bill-row';
import { groupBills, shownTime, type BillRow } from '@/bills/days';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { fabClearance, newBill, TabScreen } from '@/ui/tab-screen';
import { useFontScale } from '@/ui/font-scale';

const List = withUniwind(FlashList) as typeof FlashList;

function staleReason(error: { status?: unknown; message?: string }) {
  const offline =
    error.status === 'FETCH_ERROR' || error.status === 'TIMEOUT_ERROR';
  return offline
    ? 'Could not reach the server.'
    : (error.message ?? 'Could not load the latest bills.');
}

function Row({ item, search }: { item: BillRow; search: string }) {
  if (item.type === 'day') {
    return (
      <DayHeader day={item.id} total={item.day.totalAmount} search={search} />
    );
  }
  return (
    <BillCard
      bill={item.bill}
      first={item.first}
      last={item.last}
      search={search}
    />
  );
}

export default function Bills() {
  const list = useRef<FlashListRef<BillRow>>(null);
  // The full hint is cut in the box at large text.
  const isLargeText = useFontScale() >= 1.4;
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
  useReloadOnReturn(refetch, !!requestError);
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
    <TabScreen label='New bill' iconOnly onPress={newBill}>
      <View className='gap-4 p-5 pb-0'>
        <Text variant='title'>Bills</Text>
        <Card className='flex-row items-center gap-3 rounded-[14px] px-3.5'>
          <Icon as={Search} size={22} className='text-muted-foreground' />
          <Input
            accessibilityLabel='Search bills'
            placeholder={
              isLargeText ? 'Search bills' : 'Bill number, name or phone'
            }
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
              hitSlop={13}
              className='min-h-0 px-0'
            >
              <Icon as={X} size={22} className='text-body' />
            </Button>
          )}
        </Card>
        {error && !query.isFetchNextPageError && (
          <ErrorCard
            error={
              currentData && query.fulfilledTimeStamp
                ? {
                    status: 'status' in error ? error.status : undefined,
                    message:
                      'Showing bills from ' +
                      shownTime(query.fulfilledTimeStamp) +
                      '. ' +
                      staleReason(error),
                  }
                : error
            }
            retry={refetch}
            isRetrying={isFetching}
          />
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
        renderItem={({ item }) => <Row item={item} search={search} />}
        ListEmptyComponent={
          <View className='pt-4'>
            {pending || query.isLoading ? (
              <SkeletonRows />
            ) : (
              !error &&
              (search ? (
                // The X in the search box clears it.
                <EmptyState message='No bills match your search.' />
              ) : (
                // The floating New bill button is the one way to add.
                <Card className='p-5'>
                  <Text>No bills yet.</Text>
                </Card>
              ))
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
