import { useCallback, useEffect, useRef } from 'react';

/** Tells whether the calling component is still on the page, for an answer that
 * may come back after it has left. */
export function useMounted(): () => boolean {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return useCallback(() => mounted.current, []);
}
