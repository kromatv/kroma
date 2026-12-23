import { createContext, use, useLayoutEffect } from 'react';

/** Asks the stage to look at what stands on it again. */
export const RefitContext = createContext<() => void>(() => undefined);

/** Tells the stage that something came onto it, and when it leaves. */
export function useRefit(): void {
  const refit = use(RefitContext);
  useLayoutEffect(() => {
    refit();
    return refit;
  }, [refit]);
}
