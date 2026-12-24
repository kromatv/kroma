import { useIconShortcuts } from './use-icon-shortcuts.hook';

/** The signed-in app's side of the shortcuts on its icon. Draws nothing. */
export function IconShortcuts(): null {
  useIconShortcuts();
  return null;
}
