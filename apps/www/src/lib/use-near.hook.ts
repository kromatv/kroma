import { useEffect, useRef, useState } from 'react';

/** How far around the screen something begins to be near, and how far it no longer is. */
const COMES = { rootMargin: '50% 0px' };
const GOES = { rootMargin: '75% 0px' };

const isIn = (entries: readonly IntersectionObserverEntry[]) =>
  entries.at(-1)?.isIntersecting ?? false;

/** Whether the element is about half a screen away or less, on either side. */
export function useNear<T extends HTMLElement>() {
  const target = useRef<T>(null);
  const [isNear, setIsNear] = useState(false);
  useEffect(() => {
    if (!target.current) {
      return undefined;
    }
    const coming = new IntersectionObserver((entries) => {
      setIsNear((wasNear) => wasNear || isIn(entries));
    }, COMES);
    const going = new IntersectionObserver((entries) => {
      setIsNear((wasNear) => wasNear && isIn(entries));
    }, GOES);
    coming.observe(target.current);
    going.observe(target.current);
    return () => {
      coming.disconnect();
      going.disconnect();
    };
  }, []);
  return { target, isNear };
}
