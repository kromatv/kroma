import { useEffect, useRef } from 'react';

/** Waits `ms`, so that something over in an instant is still seen. A wait still
 *  running when its component leaves is dropped and never resolves. */
export function useShownLongEnough(ms: number): () => Promise<void> {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return () =>
    new Promise<void>((resolve) => {
      timer.current = setTimeout(resolve, ms);
    });
}
