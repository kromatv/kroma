import { useEffect, useRef } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';

interface RailIndex {
  index: number | undefined;
  onIndexChange: ((index: number) => void) | undefined;
  bring: (index: number) => void;
}

/** The tile a row says it is on, and the one a caller asks it to bring to its
 *  start. Answers the function the row reports through: a tile it already
 *  reported, or one it was just brought to, is not reported again. */
export function useRailIndex({ index, onIndexChange, bring }: Readonly<RailIndex>) {
  const reported = useRef(index ?? 0);
  const bringTo = useStableCallback(bring);
  useEffect(() => {
    if (index === undefined || index === reported.current) {
      return;
    }
    reported.current = index;
    bringTo(index);
  }, [index, bringTo]);
  return useStableCallback((next: number) => {
    if (next === reported.current) {
      return;
    }
    reported.current = next;
    onIndexChange?.(next);
  });
}
