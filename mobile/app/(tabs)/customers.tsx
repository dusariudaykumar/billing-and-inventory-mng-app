import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '@/data/api';
import type { CustomerWithDues, DueFilter } from '@/data/types';
import { CustomerSheet } from '@/forms/customer-sheet';
import { money } from '@/format';
import { Avatar } from '@/customers/avatar';
import { FilterTabs } from '@/customers/filter-tabs';
import { billCount, lastBillText } from '@/customers/words';
import {
  EmptyState,
  ErrorCard,
  SkeletonRows,
  useSnackbar,
} from '@/ui/feedback';
import { CardRow } from '@/ui/card-row';
import { Divider, ListRow } from '@/ui/list';
import { SearchBox, useSearch } from '@/ui/search';
import { TabScreen } from '@/ui/tab-screen';
import { color, ui } from '@/ui/theme';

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
          <Text style={[ui.amount, { color: color.orange }]}>
            {money(customer.dueAmount)}
          </Text>
        ) : (
          <Text style={ui.hint}>No dues</Text>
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
  const [filter, setFilter] = useState<DueFilter>(
    isFilter(params.filter) ? params.filter : 'due'
  );
  useEffect(() => {
    if (isFilter(params.filter)) setFilter(params.filter);
  }, [params.filter]);
  function changeFilter(next: DueFilter) {
    setFilter(next);
    router.setParams({ filter: next });
  }

  const [sheetOpen, setSheetOpen] = useState(false);
  const notify = useSnackbar();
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
      <FlashList
        ref={list}
        data={error && !currentData ? [] : rows}
        keyExtractor={(customer) => customer._id}
        extraData={rows.length}
        maintainVisibleContentPosition={{ disabled: true }}
        keyboardDismissMode='on-drag'
        keyboardShouldPersistTaps='handled'
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 100 }}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        onRefresh={query.refetch}
        refreshing={!!currentData && isFetching && !isFetchingNextPage}
        ItemSeparatorComponent={Divider}
        renderItem={({ item, index }) => (
          <CardRow first={index === 0} last={index === rows.length - 1}>
            <CustomerRow customer={item} filter={filter} />
          </CardRow>
        )}
        ListHeaderComponent={
          <View style={{ gap: 16, paddingTop: 20, paddingBottom: 12 }}>
            <Text style={ui.title}>Customers</Text>
            <SearchBox
              label='Search customers'
              placeholder='Name or phone number'
              search={search}
              busy={pending}
            />
            <FilterTabs
              filter={filter}
              counts={summary}
              onChange={changeFilter}
            />
            {summary && (
              <View style={ui.spread}>
                <Text style={[ui.label, { color: color.text, fontSize: 14 }]}>
                  Total to collect
                </Text>
                <Text style={[ui.amount, { fontSize: 21 }]}>
                  {money(summary.totalDue)}
                </Text>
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
          <View style={{ paddingTop: 12 }}>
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
        onSaved={(customer) =>
          notify({
            message: customer.companyName + ' saved.',
            action: {
              label: 'Open',
              onPress: () => router.push(`/customers/${customer._id}`),
            },
          })
        }
      />
    </TabScreen>
  );
}
