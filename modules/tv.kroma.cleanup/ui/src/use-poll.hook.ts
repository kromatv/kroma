import { useEffect } from 'react';
import { useRefresh } from './use-refresh.hook';

const POLL_MS = 2000;

/** Reads `route` again and again while it names one, and the whole page once it
 *  no longer does. */
export function usePoll(route: string | null): void {
  const refresh = useRefresh();
  useEffect(() => {
    if (!route) {
      return undefined;
    }
    const timer = setInterval(() => void refresh(route), POLL_MS);
    return () => {
      clearInterval(timer);
      void refresh();
    };
  }, [route, refresh]);
}
