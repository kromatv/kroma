import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

export function useMarkReleaseSeen(unseen: string | null): void {
  const { client, queries } = useWebRuntime();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!unseen) {
      return;
    }
    const { queryKey } = queries.userQueries.releases();
    void client.releases
      .markSeen(unseen)
      .then(() => queryClient.invalidateQueries({ queryKey }))
      .catch(() => undefined);
  }, [unseen, queryClient, queries, client]);
}
