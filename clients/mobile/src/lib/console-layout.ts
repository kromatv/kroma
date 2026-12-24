import { createContext, useContext } from 'react';

/** How the console is laid out: its menu beside the page shown, where the
 *  window is regular, or one screen at a time on a phone. */
export type ConsoleLayout = 'split' | 'stack';

export const ConsoleLayoutContext = createContext<ConsoleLayout>('stack');

const UNDER_A_PAGE: ReadonlySet<string> = new Set([
  'modules/[id]',
  'monitoring/[kind]/[tmdbId]',
  'requests/[id]',
]);

/** Whether the console page `route` has a way back: every one on a phone, and
 *  beside the menu only those under a page the menu lists. */
export const hasWayBack = (layout: ConsoleLayout, route: string): boolean =>
  layout === 'stack' || UNDER_A_PAGE.has(route);

/** The console's layout, `stack` outside its frame. */
export function useConsoleLayout(): ConsoleLayout {
  return useContext(ConsoleLayoutContext);
}
