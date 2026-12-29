import { useCallback, useEffect, useRef } from 'react';

const FRESH_MS = 5000;

interface Revisit {
  /** Asks the server now. */
  refresh: () => void;
  /** Asks the server for a screen that opens. Does nothing while the last answer was asked for
   *  less than five seconds ago, as when the app starts on that screen. */
  revisit: () => void;
}

/** Asks at once, and again each time `ask` changes. */
export function useRevisit(ask: () => void): Revisit {
  const askedAt = useRef(0);
  const refresh = useCallback(() => {
    askedAt.current = Date.now();
    ask();
  }, [ask]);
  const revisit = useCallback(() => {
    if (Date.now() - askedAt.current >= FRESH_MS) {
      refresh();
    }
  }, [refresh]);
  useEffect(() => refresh(), [refresh]);
  return { refresh, revisit };
}
