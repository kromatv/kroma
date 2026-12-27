import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Travel, type Way } from '#site/lib/travel';
import { watchOnScreen } from '#site/lib/watch-on-screen';

const COMES = { down: '0px 0px 50%', up: '50% 0px 0px' };

/** Further than it comes from, or it would come again and again. */
const STAYS = { down: '25% 0px 75%', up: '75% 0px 25%', past: '25% 0px' };

const atFirst = (): Way => 'down';

/** Whether the element is on screen, or the reader comes to it: half a screen before they are
 *  there, and not while they fly past. */
export function useNear<T extends HTMLElement>() {
  const target = useRef<T>(null);
  const [isNear, setIsNear] = useState(false);
  const [{ follow, way: read }] = useState(() => new Travel());
  const way = useSyncExternalStore(follow, read, atFirst);
  useEffect(
    () =>
      watchOnScreen(target, { rootMargin: STAYS[way] }, (isIn) =>
        setIsNear((wasNear) => wasNear && isIn),
      ),
    [way],
  );
  useEffect(
    () =>
      way === 'past'
        ? undefined
        : watchOnScreen(target, { rootMargin: COMES[way] }, (isIn) =>
            setIsNear((wasNear) => wasNear || isIn),
          ),
    [way],
  );
  return { target, isNear };
}
