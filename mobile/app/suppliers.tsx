import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router } from 'expo-router';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Plus from 'lucide-react-native/icons/plus';
import { api } from '@/data/api';
import type { Supplier } from '@/data/types';
import { Avatar } from '@/customers/avatar';
import { displayPhone } from '@/customers/contact';
import { SupplierSheet } from '@/suppliers/supplier-sheet';
import { Button, IconButton } from '@/ui/controls';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { CardRow } from '@/ui/card-row';
import { Divider, ListRow } from '@/ui/list';
import { SearchBox, useSearch } from '@/ui/search';
import { color, ui } from '@/ui/theme';

/** Which sheet is open: none, a new supplier, or an existing one to edit. */
type Editing = { supplier?: Supplier } | null;

export default function Suppliers() {
  const [editing, setEditing] = useState<Editing>(null);
  const insets = useSafeAreaInsets();
  const search = useSearch();
  const list = useRef<FlashListRef<Supplier>>(null);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [search.search]);

  const query = api.useSuppliersInfiniteQuery({ search: search.search });
  const { data, currentData, error, isFetching, isFetchingNextPage } = query;
  const rows = data?.pages.flatMap((page) => page.suppliers) ?? [];
  const pending = search.typing || (isFetching && !currentData);
  const total = data?.pages[0]?.totalResults;

  function loadMore() {
    if (!pending && !isFetching && query.hasNextPage && !error) {
      query.fetchNextPage();
    }
  }

  return (
    <SafeAreaView edges={['top']} style={ui.screen}>
      <View style={[ui.content, { paddingBottom: 12 }]}>
        <View style={ui.spread}>
          <IconButton label='Back' icon={ArrowLeft} onPress={router.back} />
          {total !== undefined && (
            <Text style={ui.hint}>
              {total} {total === 1 ? 'supplier' : 'suppliers'}
            </Text>
          )}
        </View>
        <Text style={ui.title}>Suppliers</Text>
        <SearchBox
          label='Search suppliers'
          placeholder='Name or business'
          search={search}
          busy={pending}
        />
        {error && !query.isFetchNextPageError && (
          <ErrorCard error={error} retry={query.refetch} />
        )}
      </View>
      <FlashList
        ref={list}
        data={error && !currentData ? [] : rows}
        keyExtractor={(supplier) => supplier._id}
        extraData={rows.length}
        maintainVisibleContentPosition={{ disabled: true }}
        keyboardDismissMode='on-drag'
        keyboardShouldPersistTaps='handled'
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 100,
        }}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        onRefresh={query.refetch}
        refreshing={!!currentData && isFetching && !isFetchingNextPage}
        ItemSeparatorComponent={Divider}
        renderItem={({ item, index }) => (
          <CardRow first={index === 0} last={index === rows.length - 1}>
            <ListRow
              title={item.companyName}
              subtitle={[
                item.name,
                displayPhone(item.contactDetails?.phone ?? ''),
              ]
                .filter(Boolean)
                .join(' · ')}
              leading={<Avatar name={item.companyName} />}
              onPress={() => setEditing({ supplier: item })}
            />
          </CardRow>
        )}
        ListEmptyComponent={
          pending || query.isLoading ? (
            <SkeletonRows />
          ) : error ? null : search.search ? (
            <EmptyState
              message='No suppliers match your search.'
              label='Clear search'
              onPress={search.clear}
            />
          ) : (
            <EmptyState
              message='No suppliers yet.'
              label='Add supplier'
              onPress={() => setEditing({})}
            />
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
      <Button
        icon={Plus}
        label='Add supplier'
        variant='fab'
        onPress={() => setEditing({})}
        style={{ position: 'absolute', right: 16, bottom: insets.bottom + 16 }}
      />
      {editing && (
        <SupplierSheet
          key={editing.supplier?._id ?? 'new'}
          supplier={editing.supplier}
          onClose={() => setEditing(null)}
        />
      )}
    </SafeAreaView>
  );
}
