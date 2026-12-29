import { type RefObject, useEffect, useState } from 'react';
import { watchSight } from '#ui/lib/dom/dom';

const ENOUGH = 0.3;

/** Whether enough of an element is in the window to be watched. An engine that
 *  cannot tell counts it in. */
export function useInSight(held: RefObject<Element | null>): boolean {
  const [inSight, setInSight] = useState(true);
  useEffect(
    () => (held.current ? watchSight(held.current, ENOUGH, setInSight) : undefined),
    [held],
  );
  return inSight;
}
