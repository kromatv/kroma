import type { NativeStackNavigationOptions } from 'expo-router';
import { createContext, useContext } from 'react';

/** How the console is laid out: its menu beside the page shown, where the
 *  window is regular, or one screen at a time on a phone. */
export type ConsoleLayout = 'split' | 'stack';

/** How wide the console's menu is at most, where it stands beside the page. */
export const CONSOLE_SIDEBAR = 320;

export const ConsoleLayoutContext = createContext<ConsoleLayout>('stack');

const UNDER_A_PAGE: ReadonlySet<string> = new Set([
  'modules/[id]',
  'monitoring/[kind]/[tmdbId]',
  'requests/[id]',
]);

const NO_WAY_BACK: NativeStackNavigationOptions = {
  headerBackVisible: false,
  headerLeft: () => null,
  unstable_headerLeftItems: undefined,
};

/** What takes the way back off the bar of the console page `route`: nothing on
 *  a phone, and beside the menu every page the menu lists. */
export const backHidden = (layout: ConsoleLayout, route: string) =>
  layout === 'stack' || UNDER_A_PAGE.has(route) ? undefined : NO_WAY_BACK;

/** The console's layout, `stack` outside its frame. */
export function useConsoleLayout(): ConsoleLayout {
  return useContext(ConsoleLayoutContext);
}
