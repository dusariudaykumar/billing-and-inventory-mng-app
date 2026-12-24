import { configureStore, isFulfilled, type Middleware } from '@reduxjs/toolkit';
import type { InfiniteData } from '@reduxjs/toolkit/query';
import { useEffect, useMemo, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { Provider } from 'react-redux';
import { api } from './api';
import { describeOutage, startOfflineCheck } from './offline-check';
import { markReturnToApp } from './reload-on-return';
import { cache, isCurrent, useSession, type Session } from './session';

const cachedQueries = new Set([
  'stores',
  'dashboard',
  'today',
  'billPages',
  'inventory',
  'stock',
  'owingCustomers',
  'allCustomers',
  'suppliers',
]);

/** Endless lists keep only their first page, as plain lists do. */
function firstPage(value: unknown) {
  if (!value || typeof value !== 'object' || !('pageParams' in value))
    return value;
  const { pages, pageParams } = value as InfiniteData<unknown, unknown>;
  return { pages: pages.slice(0, 1), pageParams: pageParams.slice(0, 1) };
}

type ApiState = Parameters<typeof api.util.selectInvalidatedBy>[0];

function readOutage(state: ApiState) {
  return describeOutage(
    api.util
      .selectInvalidatedBy(state, ['Offline'])
      .map(({ queryCacheKey }) => state.api.queries[queryCacheKey]?.status)
  );
}

function createStore(session: Session | null) {
  const persist: Middleware =
    ({ dispatch, getState }) =>
    (next) =>
    (action) => {
      const result = next(action);
      if (!session || !isCurrent(session) || !isFulfilled(action))
        return result;
      const { endpointName, originalArgs } = action.meta.arg as {
        endpointName: string;
        originalArgs?: { page?: number; search?: string };
      };
      // While one of them loads, RTK Query would hold this back and send that one again the moment it fails.
      if (readOutage(getState()) === 'failed')
        dispatch(api.util.invalidateTags(['Offline']));
      if (
        cachedQueries.has(endpointName) &&
        !originalArgs?.search &&
        (originalArgs?.page ?? 1) === 1
      ) {
        cache.setItemSync(
          endpointName,
          JSON.stringify({
            endpointName,
            arg: originalArgs,
            value: firstPage(action.payload),
          })
        );
      }
      return result;
    };
  const store = configureStore({
    reducer: { api: api.reducer },
    middleware: (getDefault) =>
      getDefault({ thunk: { extraArgument: session } }).concat(
        api.middleware,
        persist
      ),
  });
  if (session) {
    const entries = Array.from(cachedQueries).flatMap((name) => {
      const value = cache.getItemSync(name);
      return value ? [JSON.parse(value)] : [];
    });
    store.dispatch(api.util.upsertQueryEntries(entries));
  }
  return store;
}

function watchForOutages(store: ReturnType<typeof createStore>) {
  return startOfflineCheck({
    readOutage: () => readOutage(store.getState()),
    askServer: () =>
      store.dispatch(
        api.endpoints.connection.initiate(undefined, {
          subscribe: false,
          forceRefetch: true,
        })
      ),
  });
}

export function DataProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const store = useMemo(() => createStore(session), [session]);
  useEffect(() => {
    let stopOfflineCheck =
      AppState.currentState === 'background' ? null : watchForOutages(store);
    const subscription = AppState.addEventListener('change', (state) => {
      stopOfflineCheck?.();
      stopOfflineCheck = state === 'active' ? watchForOutages(store) : null;
      if (state === 'active') markReturnToApp();
    });
    return () => {
      stopOfflineCheck?.();
      subscription.remove();
      store.dispatch(api.util.resetApiState());
    };
  }, [store]);
  return (
    <Provider
      key={session?.store?._id ?? session?.user._id ?? 'guest'}
      store={store}
    >
      {children}
    </Provider>
  );
}
