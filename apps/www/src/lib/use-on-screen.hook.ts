import { type RefObject, useEffect, useState } from 'react';

/** Whether any of the element is on screen now. */
export function useOnScreen(target: RefObject<HTMLElement | null>): boolean {
  const [isOnScreen, setIsOnScreen] = useState(false);
  useEffect(() => {
    if (!target.current) {
      return undefined;
    }
    const watcher = new IntersectionObserver((entries) => {
      setIsOnScreen(entries.at(-1)?.isIntersecting ?? false);
    });
    watcher.observe(target.current);
    return () => watcher.disconnect();
  }, [target]);
  return isOnScreen;
}
