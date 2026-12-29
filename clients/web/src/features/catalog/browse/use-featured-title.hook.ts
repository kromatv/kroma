import { useEffect, useState } from 'react';

const SLIDE_MS = 8000;

/** The one of `pool` whose artwork stands behind the page now: its first title,
 * then the next one every few seconds, and the first again as soon as `pool`
 * changes. */
export function useFeaturedTitle<T>(pool: readonly T[]): T | undefined {
  const [shown, setShown] = useState({ pool, at: 0 });
  if (shown.pool !== pool) {
    setShown({ pool, at: 0 });
  }
  useEffect(() => {
    if (pool.length < 2) {
      return undefined;
    }
    const timer = setInterval(
      () => setShown(({ at }) => ({ pool, at: (at + 1) % pool.length })),
      SLIDE_MS,
    );
    return () => clearInterval(timer);
  }, [pool]);
  return pool[shown.at];
}
