import type { SessionStorage } from '@kromatv/client';

import type { MessageKey } from '@kromatv/i18n';
import { KEYBOARD_LAYOUTS, type KeyboardLayout } from '@kromatv/ui/kit';
import { reactivePref } from '#tv/shared/settings/store';

export type KeyboardLayoutPref = KeyboardLayout;

export const ALL_KEYBOARD_LAYOUTS: readonly KeyboardLayoutPref[] = KEYBOARD_LAYOUTS;

export function createKeyboardLayoutPref(storage?: SessionStorage | null) {
  return reactivePref('kroma:kbd-layout', ALL_KEYBOARD_LAYOUTS, 'abc', storage);
}

export const KEYBOARD_LAYOUT_LABEL_KEY: Record<KeyboardLayoutPref, MessageKey> = {
  abc: 'keyboardLayout.abc',
  azerty: 'keyboardLayout.azerty',
  qwerty: 'keyboardLayout.qwerty',
  qwertz: 'keyboardLayout.qwertz',
};
