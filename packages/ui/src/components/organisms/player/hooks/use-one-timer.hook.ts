import { useCallback, useEffect, useRef } from 'react';

interface OneTimer {
  start: (run: () => void, ms: number) => void;
  clear: () => void;
}

/** One timeout at a time: starting it again drops the one before, and so does unmounting. */
export function useOneTimer(): OneTimer {
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = useCallback(() => {
    if (pending.current) {
      clearTimeout(pending.current);
    }
    pending.current = null;
  }, []);
  const start = useCallback(
    (run: () => void, ms: number) => {
      clear();
      pending.current = setTimeout(run, ms);
    },
    [clear],
  );
  useEffect(() => clear, [clear]);
  return { start, clear };
}
