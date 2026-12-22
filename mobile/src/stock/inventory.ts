import { useCallback } from 'react';
import { api } from '@/data/api';

export function useStock() {
  const stock = api.useStockQuery();
  const { refetch } = stock;
  const refresh = useCallback(() => {
    refetch();
  }, [refetch]);
  return {
    items: stock.data ?? [],
    fetchedAt: stock.fulfilledTimeStamp ?? 0,
    loading: !stock.data,
    refreshing: stock.isFetching,
    error: stock.error,
    refresh,
  };
}
