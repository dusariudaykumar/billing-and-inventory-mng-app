import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { withUniwind } from 'uniwind';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import type { CustomerWithDues, DueFilter } from '@/data/types';
import { CustomerSheet } from '@/forms/customer-sheet';
import { money } from '@/format';
import { Avatar } from '@/customers/avatar';
import { FilterTabs } from '@/customers/filter-tabs';
import { billCount, lastBillText } from '@/customers/words';
import { CardRow } from '@/ui/card-row';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { ListRow } from '@/ui/list';
import { SearchBox, useSearch } from '@/ui/search';
import { fabClearance, TabScreen } from '@/ui/tab-screen';
import { overHeader, useToastAfterSheet } from '@/ui/toaster';

const List = withUniwind(FlashList) as typeof FlashList;

function CustomerRow({
  customer,
  filter,
}: {
  customer: CustomerWithDues;
  filter: DueFilter;
}) {
  const bills = filter === 'due' ? customer.dueBills : customer.bills;
  return (
    <ListRow
      title={customer.companyName}
      subtitle={
        customer.lastBillDate
          ? billCount(bills) + ' · ' + lastBillText(customer.lastBillDate)
          : 'No bills yet'
      }
      leading={<Avatar name={customer.companyName} />}
      trailing={
        customer.dueAmount > 0 ? (
          <Text variant='amount' className='text-orange'>
            {money(customer.dueAmount)}
          </Text>
        ) : (
          <Text variant='hint'>No dues</Text>
        )
      }
      onPress={() => router.push(`/customers/${customer._id}`)}
    />
  );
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
  const rows = data?.pages.flatMap((page) => page.customers) ?? [];
  const summary = data?.pages[0]?.summary;
  const pending = search.typing || (isFetching && !currentData);

  function loadMore() {
    if (!pending && !isFetching && query.hasNextPage && !error) {
      query.fetchNextPage();
    }
  }

  const empty = search.search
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
      : {
          message: 'No customers yet.',
          label: 'New customer',
          onPress: () => setSheetOpen(true),
        };

  return (
    <TabScreen label='New customer' onPress={() => setSheetOpen(true)}>
      <View className='gap-4 px-5 pt-5 pb-3'>
        <Text variant='title'>Customers</Text>
        <SearchBox
          label='Search customers'
          placeholder='Name or phone number'
          search={search}
          busy={pending}
        />
        <FilterTabs filter={filter} counts={summary} onChange={changeFilter} />
      </View>
      <List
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
            {summary && (
              <View>
                <View className='flex-row items-center gap-3'>
                  <Text variant='label' className='text-body shrink-0 text-sm'>
                    Total to collect
                  </Text>
                  <Text
                    variant='amount'
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    className='flex-1 text-right text-[21px] leading-[30px]'
                  >
                    {money(summary.totalDue)}
                  </Text>
                </View>
                {summary.deletedCustomersDue > 0 && (
                  <Text variant='hint'>
                    {money(summary.deletedCustomersDue)} of this is from deleted
                    customers.
                  </Text>
                )}
              </View>
            )}
            {error && !query.isFetchNextPageError && (
              <ErrorCard error={error} retry={query.refetch} />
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
        onSaved={() => toastAfterSheet('Customer saved.', overHeader)}
      />
    </TabScreen>
  );
}
