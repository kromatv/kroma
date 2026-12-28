import { type RefObject, useEffect, useState } from 'react';
import { watchOnScreen } from '#site/lib/watch-on-screen';

const ALMOST = { rootMargin: '10% 0px' };

/** Whether any of the element is on screen now, or about to be. */
export function useOnScreen(target: RefObject<HTMLElement | null>): boolean {
  const [isOnScreen, setIsOnScreen] = useState(false);
  useEffect(() => watchOnScreen(target, ALMOST, setIsOnScreen), [target]);
  return isOnScreen;
}
