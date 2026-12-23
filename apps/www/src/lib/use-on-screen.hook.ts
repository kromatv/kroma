import { type RefObject, useEffect, useState } from 'react';

const ALMOST = { rootMargin: '10% 0px' };

/** Whether any of the element is on screen now, or about to be. */
export function useOnScreen(target: RefObject<HTMLElement | null>): boolean {
  const [isOnScreen, setIsOnScreen] = useState(false);
  useEffect(() => {
    if (!target.current) {
      return undefined;
    }
    const watcher = new IntersectionObserver((entries) => {
      setIsOnScreen(entries.at(-1)?.isIntersecting ?? false);
    }, ALMOST);
    watcher.observe(target.current);
    return () => watcher.disconnect();
  }, [target]);
  return isOnScreen;
}
