import { useSyncExternalStore } from 'react';
import * as SecureStore from 'expo-secure-store';
import { SQLiteStorage } from 'expo-sqlite/kv-store';
import type { Login, Store, User } from './types';

export type Session = { token: string; user: User; store?: Store };
const key = 'session';
const saved = SecureStore.getItem(key);
let current: Session | null = saved ? JSON.parse(saved) : null;
export const cache = new SQLiteStorage('srd-cache.db');
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSession() {
  return useSyncExternalStore(subscribe, () => current);
}

export function isCurrent(session: Session | null) {
  return session === current;
}

function replaceSession(session: Session | null) {
  cache.clearSync();
  SecureStore.setItem(key, JSON.stringify(session));
  current = session;
  listeners.forEach((listener) => listener());
}

export function signIn({ token, _id, name, email }: Login) {
  replaceSession({ token, user: { _id, name, email } });
}

export function selectStore(store: Store) {
  if (current) replaceSession({ ...current, store });
}

export function signOut() {
  replaceSession(null);
}
