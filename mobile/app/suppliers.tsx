import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { toast } from 'sonner-native';
import { withUniwind } from 'uniwind';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Plus from 'lucide-react-native/icons/plus';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import type { Supplier } from '@/data/types';
import { Avatar } from '@/customers/avatar';
import { displayPhone } from '@/customers/contact';
import { SupplierSheet } from '@/suppliers/supplier-sheet';
import { CardRow } from '@/ui/card-row';
import { ConfirmDialog } from '@/ui/confirm-dialog';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { SearchBox, useSearch } from '@/ui/search';
import { SafeAreaView } from '@/ui/tab-screen';
import { overHeader, useToastAfterSheet } from '@/ui/toaster';

const List = withUniwind(FlashList) as typeof FlashList;

/** The whole business name; the phone first on the line under it, as it tells two suppliers apart for sure. */
function SupplierRow({
  supplier,
  onPress,
}: {
  supplier: Supplier;
  onPress: () => void;
}) {
  const detail = [
    displayPhone(supplier.contactDetails?.phone ?? ''),
    supplier.name,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      android_ripple={{ color: '#80808033' }}
      className='bg-card min-h-[66px] flex-row items-center gap-3 px-4 py-3'
    >
      <Avatar name={supplier.companyName} />
      <View className='min-w-0 flex-1 gap-0.5'>
        <Text variant='label'>{supplier.companyName}</Text>
        {!!detail && (
          <Text variant='hint' numberOfLines={1}>
            {detail}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** Which sheet is open: none, a new supplier, or an existing one to edit. */
type Editing = { supplier?: Supplier } | null;

export default function Suppliers() {
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<Supplier | null>(null);
  const [failedDelete, setFailedDelete] = useState<Supplier | null>(null);
  const insets = useSafeAreaInsets();
  const toastAfterSheet = useToastAfterSheet(!!editing);
  const search = useSearch();
  const list = useRef<FlashListRef<Supplier>>(null);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [search.search]);

  const query = api.useSuppliersInfiniteQuery({ search: search.search });
  useReloadOnReturn(query.refetch);
  const [remove, removed] = api.useDeleteSupplierMutation();
  const deleteSent = useRef(false);
  const { data, currentData, error, isFetching, isFetchingNextPage } = query;
  const rows = data?.pages.flatMap((page) => page.suppliers) ?? [];
  const pending = search.typing || (isFetching && !currentData);
  const total = data?.pages[0]?.totalResults;

  function loadMore() {
    if (!pending && !isFetching && query.hasNextPage && !error) {
      query.fetchNextPage();
    }
  }

  async function confirmDelete(supplier: Supplier) {
    if (deleteSent.current) return;
    deleteSent.current = true;
    setDeleting(null);
    setFailedDelete(null);
    const result = await remove(supplier._id);
    deleteSent.current = false;
    if (result.error) setFailedDelete(supplier);
    else toast('Supplier deleted.', overHeader);
  }

  return (
    <SafeAreaView edges={['top']} className='bg-background flex-1'>
      <View className='gap-4 px-5 pt-2 pb-3'>
        <View className='flex-row items-center justify-between'>
          <Button
            size='icon'
            variant='outline'
            accessibilityLabel='Back'
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} />
          </Button>
          {total !== undefined && (
            <Text variant='hint'>
              {total} {total === 1 ? 'supplier' : 'suppliers'}
            </Text>
          )}
        </View>
        <Text variant='title'>Suppliers</Text>
        <SearchBox
          label='Search suppliers'
          placeholder='Name or business'
          search={search}
          busy={pending}
        />
        {error && !query.isFetchNextPageError && (
          <ErrorCard error={error} retry={query.refetch} />
        )}
        {removed.error && failedDelete && (
          <ErrorCard
            error={{
              message: `${failedDelete.companyName} was not deleted. ${removed.error.message}`,
            }}
            retry={() => void confirmDelete(failedDelete)}
          />
        )}
      </View>
      <List
        ref={list}
        data={error && !currentData ? [] : rows}
        keyExtractor={(supplier) => supplier._id}
        extraData={rows.length}
        maintainVisibleContentPosition={{ disabled: true }}
        keyboardDismissMode='on-drag'
        keyboardShouldPersistTaps='handled'
        contentContainerClassName='px-5'
        contentContainerStyle={{ paddingBottom: insets.bottom + 112 }}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        onRefresh={query.refetch}
        refreshing={!!currentData && isFetching && !isFetchingNextPage}
        ItemSeparatorComponent={Separator}
        renderItem={({ item, index }) => (
          <CardRow first={index === 0} last={index === rows.length - 1}>
            <SupplierRow
              supplier={item}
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
            <EmptyState message='No suppliers yet.' />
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
      <View className='absolute right-4' style={{ bottom: insets.bottom + 16 }}>
        <Button size='fab' onPress={() => setEditing({})}>
          <Icon as={Plus} size={22} className='text-primary-foreground' />
          <Text numberOfLines={1}>Add supplier</Text>
        </Button>
      </View>
      {editing && (
        <SupplierSheet
          key={editing.supplier?._id ?? 'new'}
          supplier={editing.supplier}
          onSaved={() => toastAfterSheet('Supplier saved.', overHeader)}
          onDelete={(supplier) => {
            setEditing(null);
            setDeleting(supplier);
          }}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title='Delete supplier?'
        body={
          (deleting?.companyName ?? '') +
          ' leaves the Suppliers list. You cannot undo this.'
        }
        action='Delete'
        destructive
        testID='confirm-delete-supplier'
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && void confirmDelete(deleting)}
      />
    </SafeAreaView>
  );
}
