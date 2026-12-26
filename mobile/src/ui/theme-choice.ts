// Relative imports only: the unit tests run this file directly in Node.
import type { KeyValueStore } from '../bill/kept-bills';

export const themeChoices = ['system', 'light', 'dark'] as const;
export type ThemeChoice = (typeof themeChoices)[number];
const themeKey = 'theme';

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return themeChoices.some((choice) => choice === value);
}

/** The saved choice; a phone with none, or with an unknown one, follows the phone. */
export function readThemeChoice(
  store: Pick<KeyValueStore, 'getItemSync'>,
): ThemeChoice {
  const saved = store.getItemSync(themeKey);
  return isThemeChoice(saved) ? saved : 'system';
}

export function saveThemeChoice(
  store: Pick<KeyValueStore, 'setItemSync'>,
  choice: ThemeChoice,
) {
  store.setItemSync(themeKey, choice);
}
