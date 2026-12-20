import { useCallback, useMemo } from 'react';
import { api } from '@/data/api';
import type { Inventory, Item } from '@/data/types';

const limit = 100;
export const lowThreshold = 10;

// Home only returns five low items. Inventory has no ID lookup or low-stock filter.
const stockApi = api.injectEndpoints({
  endpoints: (build) => ({
    remainingStock: build.query<Item[], void>({
      async queryFn(_arg, _api, _options, fetch) {
        const items: Item[] = [];
        for (let page = 2; ; page++) {
          const result = await fetch({
            url: 'inventory',
            params: { page, limit },
          });
          if (result.error) return { error: result.error };
          const data = result.data as Inventory;
          items.push(...data.items);
          if (page >= data.totalPages) return { data: items };
        }
      },
      providesTags: ['Inventory'],
    }),
  }),
});

export function useStock() {
  const first = api.useInventoryQuery({ limit });
  const more = (first.data?.totalPages ?? 0) > 1;
  const rest = stockApi.useRemainingStockQuery(undefined, { skip: !more });
  const items = useMemo(() => {
    if (!first.data) return [];
    if (!more || !rest.data) return first.data.items;
    const byId = new Map<string, Item>();
    for (const item of [...first.data.items, ...rest.data])
      byId.set(item._id, item);
    return Array.from(byId.values());
  }, [first.data, more, rest.data]);
  const refresh = useCallback(() => {
    first.refetch();
    if (more) rest.refetch();
  }, [first.refetch, rest.refetch, more]);
  return {
    items,
    loading: !first.data || (more && !rest.data),
    refreshing: first.isFetching || rest.isFetching,
    error: first.error ?? rest.error,
    refresh,
  };
}

export function stockUnit(units: string) {
  if (/^(pcs?|pieces?)$/i.test(units)) return 'pcs';
  return units.toLowerCase() === 'kg' ? 'KG' : units;
}
