import { configureStore, isFulfilled, type Middleware } from '@reduxjs/toolkit';
import { useEffect, useMemo, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { Provider } from 'react-redux';
import { api } from './api';
import { cache, isCurrent, useSession, type Session } from './session';

const cachedQueries = [
  'stores',
  'dashboard',
  'today',
  'sales',
  'billPages',
  'inventory',
  'customers',
] as const;
type CachedQuery = (typeof cachedQueries)[number];

function createStore(session: Session | null) {
  const persist: Middleware = () => (next) => (action) => {
    const result = next(action);
    if (!session || !isCurrent(session) || !isFulfilled(action)) return result;
    const { endpointName, originalArgs } = action.meta.arg as {
      endpointName: CachedQuery;
      originalArgs?: { page?: number; search?: string };
    };
    if (
      cachedQueries.includes(endpointName) &&
      !originalArgs?.search &&
      (originalArgs?.page ?? 1) === 1
    ) {
      const value = api.endpoints.billPages.matchFulfilled(action)
        ? { pages: [action.payload.pages[0]], pageParams: [1] }
        : action.payload;
      cache.setItemSync(
        endpointName,
        JSON.stringify({
          endpointName,
          arg: originalArgs,
          value,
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
    const entries = cachedQueries.flatMap((name) => {
      const value = cache.getItemSync(name);
      return value ? [JSON.parse(value)] : [];
    });
    store.dispatch(api.util.upsertQueryEntries(entries));
  }
  return store;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const store = useMemo(() => createStore(session), [session]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      store.dispatch(
        state === 'active'
          ? api.internalActions.onFocus()
          : api.internalActions.onFocusLost()
      );
    });
    return () => {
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
