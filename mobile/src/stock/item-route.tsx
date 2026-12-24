import type { ReactNode } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import type { Item } from '@/data/types';
import { ErrorCard, EmptyState, SkeletonRows } from '@/ui/feedback';
import { SafeAreaView } from '@/ui/tab-screen';
import { useStock } from './inventory';

export type ItemState = {
  item: Item;
  loadError: ReactNode;
  // When the server last answered for this item; 0 until it has.
  fetchedAt: number;
  refresh: () => void;
};

export function ItemRoute({
  children,
}: {
  children: (state: ItemState) => ReactNode;
}) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, loading, refreshing, error, refresh, fetchedAt } = useStock();
  useReloadOnReturn(refresh);
  const home = api.endpoints.dashboard.useQueryState(undefined);
  const item =
    items.find((row) => row._id === id) ??
    (loading
      ? home.data?.lowStockItems.find((row) => row._id === id)
      : undefined);
  const loadError = error && (
    <ErrorCard error={error} retry={refresh} isRetrying={refreshing} />
  );
  if (item) {
    const fresh = items.some((row) => row._id === id);
    return children({
      item,
      loadError,
      fetchedAt: fresh ? fetchedAt : 0,
      refresh,
    });
  }
  return (
    <SafeAreaView className='bg-background flex-1'>
      <View className='gap-4 p-5'>
        <Button
          size='icon'
          variant='outline'
          accessibilityLabel='Back'
          onPress={() => router.back()}
        >
          <Icon as={ArrowLeft} size={22} />
        </Button>
        {loadError ??
          (loading ? (
            <SkeletonRows />
          ) : (
            <EmptyState
              message='This item is no longer in stock.'
              label='All stock'
              onPress={() => router.dismissTo('/stock')}
            />
          ))}
      </View>
    </SafeAreaView>
  );
}
