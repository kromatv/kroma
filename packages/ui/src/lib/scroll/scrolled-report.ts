import { createContext } from 'react';

/** Where the nearest page scroller reports leaving or returning to its start. */
export const ScrolledReport = createContext<((scrolled: boolean) => void) | null>(null);
