import { createContext, use } from 'react';
import type { PerfSearch } from '#admin/features/performance/performance-tabs';

interface PerfNav {
  search: PerfSearch;
  go: (next: PerfSearch) => void;
}

/** What the Performance page shows and how it moves to another view of
 *  itself: the page provides it, and what opens a drawer reads it. */
export const PerfNavContext = createContext<PerfNav>({ search: {}, go: () => undefined });

/** The view the Performance page shows, and how to move it. */
export function usePerfNav(): PerfNav {
  return use(PerfNavContext);
}
