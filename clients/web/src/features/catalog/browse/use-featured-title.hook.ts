import { useEffect, useMemo, useState } from 'react';
import { type Featurable, featuredTitles } from '#web/features/catalog/browse/featured-titles';

const SLIDE_MS = 8000;

/** The title whose artwork stands behind the page now: the best rated of
 * `titles` first, then the next one every few seconds, and the best again as
 * soon as `titles` changes. */
export function useFeaturedTitle<T extends Featurable>(titles: readonly T[]): T | undefined {
  const pool = useMemo(() => featuredTitles(titles), [titles]);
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
