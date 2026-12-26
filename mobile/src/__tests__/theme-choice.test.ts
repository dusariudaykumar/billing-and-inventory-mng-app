import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isThemeChoice,
  readThemeChoice,
  saveThemeChoice,
} from '../ui/theme-choice.ts';

function memoryStore() {
  const items = new Map<string, string>();
  return {
    items,
    getItemSync: (key: string) => items.get(key) ?? null,
    setItemSync: (key: string, value: string) => void items.set(key, value),
  };
}

test('a phone with no saved choice follows the phone', () => {
  assert.equal(readThemeChoice(memoryStore()), 'system');
});

test('the last saved choice is read back, also after going back to System', () => {
  const store = memoryStore();
  for (const choice of ['dark', 'light', 'system'] as const) {
    saveThemeChoice(store, choice);
    assert.equal(readThemeChoice(store), choice);
  }
});

test('a saved value the app does not know follows the phone', () => {
  const store = memoryStore();
  saveThemeChoice(store, 'dark');
  for (const key of store.items.keys()) store.items.set(key, 'sepia');
  assert.equal(readThemeChoice(store), 'system');
});

test('a tap on the selected part sends no value, which is not a choice', () => {
  assert.equal(isThemeChoice(undefined), false);
});
