import { useContext } from 'react';
import { PageScrollContext, RowContext } from '#ui/lib/scroll/reveal-contexts';

/** What brings the row of the page this is in to where the focus would, for a hand that uses it. */
export function useRevealRow(): () => void {
  const page = useContext(PageScrollContext);
  const row = useContext(RowContext);
  return () => {
    if (row) {
      page?.(row);
    }
  };
}
