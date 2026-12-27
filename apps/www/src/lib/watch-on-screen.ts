import type { RefObject } from 'react';

/** Says whether the element is on screen each time that changes, until what it gives back is
 *  called. An empty ref is not watched. */
export function watchOnScreen(
  { current: element }: RefObject<Element | null>,
  options: IntersectionObserverInit,
  onChange: (isOnScreen: boolean) => void,
): (() => void) | undefined {
  if (!element) {
    return undefined;
  }
  const watcher = new IntersectionObserver(
    (entries) => onChange(entries.slice(-1).some(({ isIntersecting }) => isIntersecting)),
    options,
  );
  watcher.observe(element);
  return () => watcher.disconnect();
}
