import { useEffect, useRef, useState } from 'react';
import { Keyboard, useWindowDimensions, View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { withUniwind } from 'uniwind';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import type { CustomerWithDues, DueFilter } from '@/data/types';
import { figuresTime, indiaDay, money } from '@/format';
import { CustomerSheet } from '@/forms/customer-sheet';
import { CustomerRow } from '@/customers/customer-row';
import { FilterTabs } from '@/customers/filter-tabs';
import { CardRow } from '@/ui/card-row';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { SearchBox, useSearch } from '@/ui/search';
import { fabClearance, TabScreen } from '@/ui/tab-screen';
import { useToastAfterSheet } from '@/ui/toaster';
import { useFontScale } from '@/ui/font-scale';

const List = withUniwind(FlashList) as typeof FlashList;

function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

function isFilter(value: unknown): value is DueFilter {
  return value === 'due' || value === 'all';
}

export default function Customers() {
  const params = useLocalSearchParams<{ filter?: string }>();
  const filter: DueFilter = isFilter(params.filter) ? params.filter : 'due';
  function changeFilter(next: DueFilter) {
    router.setParams({ filter: next });
  }

  const [sheetOpen, setSheetOpen] = useState(false);
  const toastAfterSheet = useToastAfterSheet(sheetOpen);
  const search = useSearch();
  const keyboardOpen = useKeyboardOpen();
  const list = useRef<FlashListRef<CustomerWithDues>>(null);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [search.search, filter]);

  const owing = api.useOwingCustomersInfiniteQuery(
    { search: search.search },
    { skip: filter !== 'due' }
  );
  const all = api.useAllCustomersInfiniteQuery(
    { search: search.search },
    { skip: filter !== 'all' }
  );
  const query = filter === 'due' ? owing : all;
  const { data, currentData, error, isFetching, isFetchingNextPage } = query;
  useReloadOnReturn(query.refetch, !!error);
  const { width } = useWindowDimensions();
  const fontScale = useFontScale();
  // A display-size change keeps the screen open; a fresh mount lays the list and search out at the new size at once.
  const layoutKey = width + ' ' + fontScale;
  const rows = data?.pages.flatMap((page) => page.customers) ?? [];
  const summary = data?.pages[0]?.summary;
  const pending = search.typing || (isFetching && !currentData);

  function loadMore() {
    if (!pending && !isFetching && query.hasNextPage && !error) {
      query.fetchNextPage();
    }
  }

  const noCustomers = summary?.all === 0;
  const empty = noCustomers
    ? { message: 'No customers yet.' }
    : search.search
    ? {
        message: 'No customers match your search.',
        label: 'Clear search',
        onPress: search.clear,
      }
    : filter === 'due'
      ? {
          message: 'Nobody owes you money right now.',
          label: 'Show all customers',
          onPress: () => changeFilter('all'),
        }
      : { message: 'No customers yet.' };
  // After a failed refresh the last list stays; the message says how old it is, as on Home.
  const listError =
    error && data && query.fulfilledTimeStamp
      ? {
          status: 'status' in error ? error.status : undefined,
          message:
            'Showing customers from ' +
            figuresTime(query.fulfilledTimeStamp, indiaDay()) +
            '. Could not reach the server.',
        }
      : error;

  return (
    <TabScreen label='New customer' iconOnly onPress={() => setSheetOpen(true)}>
      <View key={'search ' + layoutKey} className='gap-4 px-5 pt-5 pb-3'>
        {/* With the keyboard up at a large font, the title and total would leave no room for a whole result. */}
        {!keyboardOpen && <Text variant='title'>Customers</Text>}
        <SearchBox
          label='Search customers'
          placeholder='Name or phone number'
          search={search}
          busy={pending}
        />
        {/* While typing at a large font, the tabs would push the first result under the keyboard. */}
        {!keyboardOpen && (
          <FilterTabs
            filter={filter}
            counts={search.search ? undefined : summary}
            onChange={changeFilter}
          />
        )}
      </View>
      <List
        key={'list ' + layoutKey}
        ref={list}
        data={error && !currentData ? [] : rows}
        keyExtractor={(customer) => customer._id}
        extraData={rows.length}
        maintainVisibleContentPosition={{ disabled: true }}
        keyboardDismissMode='on-drag'
        keyboardShouldPersistTaps='handled'
        contentContainerClassName={'px-5 ' + fabClearance}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        onRefresh={query.refetch}
        refreshing={!!currentData && isFetching && !isFetchingNextPage}
        ItemSeparatorComponent={Separator}
        renderItem={({ item, index }) => (
          <CardRow first={index === 0} last={index === rows.length - 1}>
            <CustomerRow customer={item} filter={filter} />
          </CardRow>
        )}
        ListHeaderComponent={
          <View className='gap-3 pb-3'>
            {summary && !keyboardOpen && (
              <View className='flex-row flex-wrap items-center justify-between gap-x-3'>
                <Text variant='label' className='text-body text-sm'>
                  {search.search
                    ? 'Total to collect, all customers'
                    : 'Total to collect'}
                </Text>
                <Text
                  variant='amount'
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  className='ml-auto max-w-full text-[21px] leading-[30px]'
                >
                  {money(summary.totalDue)}
                </Text>
              </View>
            )}
            {listError && !query.isFetchNextPageError && (
              <ErrorCard
                error={listError}
                retry={query.refetch}
                isRetrying={isFetching}
              />
            )}
          </View>
        }
        ListEmptyComponent={
          pending || query.isLoading ? (
            <SkeletonRows />
          ) : error ? null : (
            <EmptyState {...empty} />
          )
        }
        ListFooterComponent={
          <View className='pt-3'>
            {isFetchingNextPage && <SkeletonRows count={1} />}
            {error && query.isFetchNextPageError && (
              <ErrorCard error={error} retry={query.fetchNextPage} />
            )}
          </View>
        }
      />
      <CustomerSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onSaved={() => toastAfterSheet('Customer saved.')}
      />
    </TabScreen>
  );
}
