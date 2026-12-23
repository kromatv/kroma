import { use, useEffect } from 'react';
import { SeenContext } from '#site/components/scene/seen.context';

/** Lets a film play while its scene is on screen. `after` is how long the scene is seen first, in
 *  milliseconds. */
export function useStart(begin: () => () => void, after = 0): void {
  const isSeen = use(SeenContext);
  useEffect(() => {
    if (!isSeen) {
      return undefined;
    }
    let stop = () => {};
    const start = setTimeout(() => {
      stop = begin();
    }, after);
    return () => {
      clearTimeout(start);
      stop();
    };
  }, [isSeen, begin, after]);
}
