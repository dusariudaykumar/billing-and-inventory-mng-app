import type { ReactNode } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import { api } from '@/data/api';
import type { Item } from '@/data/types';
import { IconButton } from '@/ui/controls';
import { ErrorCard, EmptyState, SkeletonRows } from '@/ui/feedback';
import { ui } from '@/ui/theme';
import { useStock } from './inventory';

export function ItemRoute({
  children,
}: {
  children: (item: Item, loadError: ReactNode) => ReactNode;
}) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, loading, error, refresh } = useStock();
  const home = api.endpoints.dashboard.useQueryState(undefined);
  const item =
    items.find((row) => row._id === id) ??
    (loading && home.data?.lowStockItems.find((row) => row._id === id));
  const loadError = error && <ErrorCard error={error} retry={refresh} />;
  if (item) return children(item, loadError);
  return (
    <SafeAreaView style={ui.screen}>
      <View style={ui.content}>
        <IconButton icon={ArrowLeft} label='Back' onPress={router.back} />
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
