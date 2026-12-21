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

/** Reloads a screen's data when the app comes back while the screen is on top, or when the screen is opened after that. */
export function useReloadOnReturn(reload: () => void) {
  const focused = useIsFocused();
  const lastReturn = useSyncExternalStore(subscribe, () => returnedAt);
  const reloadedFor = useRef(lastReturn);
  const latestReload = useRef(reload);
  useEffect(() => {
    latestReload.current = reload;
  });
  useEffect(() => {
    if (!focused || reloadedFor.current === lastReturn) return;
    reloadedFor.current = lastReturn;
    latestReload.current();
  }, [focused, lastReturn]);
}
