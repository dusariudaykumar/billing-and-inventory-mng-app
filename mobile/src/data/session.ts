import { useSyncExternalStore } from 'react';
import * as SecureStore from 'expo-secure-store';
import { SQLiteStorage } from 'expo-sqlite/kv-store';
import { keysToForget } from '../bill/kept-bills';
import type { Login, Store, User } from './types';

export type Session = { token: string; user: User; store?: Store };
const key = 'session';
const saved = SecureStore.getItem(key);
type ExpiredSession = Pick<Session, 'user' | 'store'>;
const restored: Session | ExpiredSession | null = saved
  ? JSON.parse(saved)
  : null;
let current = restored && 'token' in restored ? restored : null;
let expired = current ? null : restored;

export function expiredEmail() {
  return expired?.user.email;
}
export const cache = new SQLiteStorage('srd-cache.db');
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function onSessionChange(listener: () => void) {
  return subscribe(listener);
}

export function useSession() {
  return useSyncExternalStore(subscribe, () => current);
}

export function isCurrent(session: Session | null) {
  return session === current;
}

function replaceSession(
  session: Session | null,
  previous: ExpiredSession | null = null
) {
  const before = current?.user ?? expired?.user;
  const after = session?.user ?? previous?.user;
  const stayingUserId = before && after?._id === before._id ? before._id : null;
  for (const name of keysToForget(cache.getAllKeysSync(), stayingUserId))
    cache.removeItemSync(name);
  SecureStore.setItem(key, JSON.stringify(session ?? previous));
  expired = previous;
  current = session;
  listeners.forEach((listener) => listener());
}

export function signIn({ token, _id, name, email }: Login) {
  const store = expired?.user._id === _id ? expired.store : undefined;
  replaceSession({ token, user: { _id, name, email }, store });
}

export function selectStore(store: Store) {
  if (current) replaceSession({ ...current, store });
}

export function expireSession(session: Session) {
  if (isCurrent(session))
    replaceSession(null, { user: session.user, store: session.store });
}

export function signOut() {
  replaceSession(null);
}
