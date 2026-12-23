import { useHydrated } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useSeen } from '#site/lib/use-seen.hook';
import { wantsMotion } from '#site/lib/wants-motion';

const EVERY_MS = 24;
const AT_ONCE = 2;

/** How many of `length` characters are written: all of them until the page is alive, then none,
 *  then one after another once the element is in sight. */
export function useTyped<T extends HTMLElement>(length: number) {
  const { target, isSeen } = useSeen<T>();
  const [count, setCount] = useState(0);
  const writes = useHydrated() && wantsMotion();
  const typed = writes ? Math.min(count, length) : length;
  const goesOn = writes && isSeen && typed < length;

  useEffect(() => {
    if (!goesOn) {
      return undefined;
    }
    const writing = setInterval(() => setCount((before) => before + AT_ONCE), EVERY_MS);
    return () => clearInterval(writing);
  }, [goesOn]);

  return { target, typed, isWritten: typed === length };
}
