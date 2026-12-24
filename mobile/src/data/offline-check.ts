import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { api } from './api';

type ApiStore = {
  getState: () => Parameters<typeof api.util.selectInvalidatedBy>[0];
  dispatch: ThunkDispatch<ReturnType<ApiStore['getState']>, unknown, UnknownAction>;
};

/** While a query is failed for want of a server, asks every 5 s; the first answer reloads every 'Offline' query. */
export function startOfflineCheck(store: ApiStore) {
  const timer = setInterval(() => {
    const failed = api.util.selectInvalidatedBy(store.getState(), ['Offline']);
    if (failed.length === 0) return;
    void store.dispatch(
      api.endpoints.connection.initiate(undefined, {
        subscribe: false,
        forceRefetch: true,
      })
    );
  }, 5000);
  return () => clearInterval(timer);
}
