import { useCallback, useContext } from 'react';
import { ScrolledReport } from './scrolled-report';

/** Tells the screen's own listener and the frame around that a page left or returned to its
 *  start. */
export function useScrolledReport(own?: (scrolled: boolean) => void): (scrolled: boolean) => void {
  const frame = useContext(ScrolledReport);
  return useCallback(
    (scrolled) => {
      own?.(scrolled);
      frame?.(scrolled);
    },
    [own, frame],
  );
}
