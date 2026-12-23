import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Travel, type Way } from '#site/lib/travel';

/** How far above and below the screen something begins to be near, by where the reader goes. */
const COMES = { down: '0px 0px 50%', up: '50% 0px 0px' };

/** How far what is near still is. It is further, or it would come again and again. */
const STAYS = { down: '25% 0px 75%', up: '75% 0px 25%', past: '25% 0px' };

const atFirst = (): Way => 'down';

function watch(element: Element, rootMargin: string, onIn: (isIn: boolean) => void) {
  const watcher = new IntersectionObserver(
    (entries) => onIn(entries.at(-1)?.isIntersecting ?? false),
    { rootMargin },
  );
  watcher.observe(element);
  return () => watcher.disconnect();
}

/** Whether the element is on screen, or the reader comes to it: half a screen before they are
 *  there, and not while they fly past. */
export function useNear<T extends HTMLElement>() {
  const target = useRef<T>(null);
  const [isNear, setIsNear] = useState(false);
  const [{ follow, way: read }] = useState(() => new Travel());
  const way = useSyncExternalStore(follow, read, atFirst);
  useEffect(() => {
    const element = target.current;
    return element
      ? watch(element, STAYS[way], (isIn) => setIsNear((wasNear) => wasNear && isIn))
      : undefined;
  }, [way]);
  useEffect(() => {
    const element = target.current;
    return element && way !== 'past'
      ? watch(element, COMES[way], (isIn) => setIsNear((wasNear) => wasNear || isIn))
      : undefined;
  }, [way]);
  return { target, isNear };
}
