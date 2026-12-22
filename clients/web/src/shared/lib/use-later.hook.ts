import { useCallback, useEffect, useRef } from 'react';
import { useMounted } from '#web/shared/lib/use-mounted.hook';

/** `setTimeout` owned by the calling component: a callback still waiting when
 * it unmounts, or handed over after that, never runs. */
export function useLater(): (run: () => void, ms: number) => void {
  const isMounted = useMounted();
  const pending = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const timers = pending.current;
    return () => {
      for (const timer of timers) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  return useCallback(
    (run: () => void, ms: number) => {
      if (!isMounted()) {
        return;
      }
      const timer = setTimeout(() => {
        pending.current.delete(timer);
        run();
      }, ms);
      pending.current.add(timer);
    },
    [isMounted],
  );
}
