import { useEffect, useEffectEvent } from 'react';

interface Wait {
  ms: number;
  while: boolean;
}

/** Runs `then` once `while` has held for `ms` without a break. */
export function useAfter({ ms, while: holds }: Wait, then: () => void): void {
  const run = useEffectEvent(then);
  useEffect(() => {
    if (!holds) {
      return undefined;
    }
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  }, [ms, holds]);
}
