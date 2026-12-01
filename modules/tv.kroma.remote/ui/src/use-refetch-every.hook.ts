import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

/** Refetches the mounted `GET` hooks of the route at `path` every `everyMs`,
 *  keeping the answer they show live. A failed refetch keeps the last one. */
export function useRefetchEvery(path: string, everyMs: number): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    const timer = setInterval(() => {
      void queryClient.refetchQueries({
        type: 'active',
        predicate: ({ queryKey }) => queryKey.at(-1) === path,
      });
    }, everyMs);
    return () => clearInterval(timer);
  }, [queryClient, path, everyMs]);
}
