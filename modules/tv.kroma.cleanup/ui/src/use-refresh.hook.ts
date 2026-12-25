import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

const MODULE = ['admin', 'module', 'tv.kroma.cleanup'] as const;

/** Reads again everything this page shows, or the one route named. */
export function useRefresh() {
  const queries = useQueryClient();
  return useCallback(
    (...route: readonly string[]) => queries.invalidateQueries({ queryKey: [...MODULE, ...route] }),
    [queries],
  );
}
