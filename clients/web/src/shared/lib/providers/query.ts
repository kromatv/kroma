import { QueryClient } from '@tanstack/react-query';

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        // The client refreshes a 401 by itself.
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}
