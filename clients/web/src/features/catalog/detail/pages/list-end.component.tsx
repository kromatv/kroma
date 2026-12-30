import { useEffect, useEffectEvent, useRef } from 'react';

const ONE_SCREEN_AHEAD = '0px 0px 100% 0px';

const isAhead = ({ isIntersecting, boundingClientRect }: IntersectionObserverEntry) =>
  isIntersecting && boundingClientRect.top > window.innerHeight / 3;

/** Ends a list that goes on: `onNear` runs once it is drawn, or comes, within a screen of the
 *  window. It stays quiet for a viewer who jumped past the list. */
export function ListEnd({ onNear }: Readonly<{ onNear: () => void }>) {
  const end = useRef<HTMLDivElement>(null);
  const near = useEffectEvent(onNear);

  useEffect(() => {
    if (!end.current) {
      return undefined;
    }
    const watcher = new IntersectionObserver(
      (sights) => {
        if (sights.some(isAhead)) {
          near();
        }
      },
      { rootMargin: ONE_SCREEN_AHEAD },
    );
    watcher.observe(end.current);
    return () => watcher.disconnect();
  }, []);

  return <div ref={end} />;
}
