import { createContext, useContext } from 'react';

/** How the console is laid out: its menu beside the page shown, where the
 *  window is regular, or one screen at a time on a phone. */
export type ConsoleLayout = 'split' | 'stack';

export const ConsoleLayoutContext = createContext<ConsoleLayout>('stack');

/** The console's layout, `stack` outside its frame. */
export function useConsoleLayout(): ConsoleLayout {
  return useContext(ConsoleLayoutContext);
}
