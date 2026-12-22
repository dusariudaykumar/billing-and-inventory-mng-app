import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useIsFocused } from 'expo-router';

let returnedAt = 0;
const listeners = new Set<() => void>();

export function markReturnToApp() {
  returnedAt = Date.now();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Reloads a screen's data when the app comes back while the screen is on top, or when the screen is opened after that.
 * A screen whose last load failed also reloads each time the worker comes back to it, so a past outage does not stay.
 */
export function useReloadOnReturn(reload: () => void, hasFailed = false) {
  const focused = useIsFocused();
  const lastReturn = useSyncExternalStore(subscribe, () => returnedAt);
  const reloadedFor = useRef(lastReturn);
  const wasFocused = useRef(focused);
  const latestReload = useRef(reload);
  useEffect(() => {
    latestReload.current = reload;
  });
  useEffect(() => {
    const isBackInView = focused && !wasFocused.current;
    wasFocused.current = focused;
    if (!focused) return;
    if (reloadedFor.current !== lastReturn) {
      reloadedFor.current = lastReturn;
      latestReload.current();
    } else if (isBackInView && hasFailed) latestReload.current();
  }, [focused, lastReturn, hasFailed]);
}
