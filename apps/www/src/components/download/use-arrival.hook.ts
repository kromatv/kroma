import { useEffect, useRef } from 'react';
import { deviceFromHash } from '#site/lib/download-devices';

/** Brings into view what an address with a device at its end, `/download#lg`, leads to. */
export function useArrival<Target extends HTMLElement>() {
  const target = useRef<Target>(null);
  useEffect(() => {
    const arrive = () => {
      if (deviceFromHash(globalThis.location.hash)) {
        target.current?.scrollIntoView();
      }
    };
    const frame = requestAnimationFrame(arrive);
    globalThis.addEventListener('hashchange', arrive);
    return () => {
      cancelAnimationFrame(frame);
      globalThis.removeEventListener('hashchange', arrive);
    };
  }, []);
  return target;
}
