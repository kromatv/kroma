import { useEffect, useState } from 'react';

/** How many of a page's `count` parts to draw: the `first` ones at once, then one
 *  more a frame, so that what is on screen never waits for what is under it. */
export function useDrawnInSteps(count: number, first: number): number {
  const [drawn, setDrawn] = useState(first);

  useEffect(() => {
    if (drawn >= count) {
      return undefined;
    }
    const frame = requestAnimationFrame(() => setDrawn(drawn + 1));
    return () => cancelAnimationFrame(frame);
  }, [count, drawn]);

  return Math.min(drawn, count);
}
