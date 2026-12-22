import type { RequestId } from '@kromatv/client/requests';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useRequestEvents } from '#web/features/requests/mine/use-request-events.hook';
import { useRefusalNotice } from '#web/shared/lib/connection/use-refusal-notice.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const POLL_MS = 15_000;

function useCancel(reload: () => Promise<void>) {
  const { client } = useWebRuntime();
  const sayRefused = useRefusalNotice('requests.actionFailed');
  const [cancelling, setCancelling] = useState<RequestId | null>(null);
  const cancel = async (id: RequestId) => {
    setCancelling(id);
    await client.requests.delete(id).then(reload, sayRefused);
    setCancelling(null);
  };
  return { cancelling, cancel };
}

/** The reader's own requests, how far each download is, and the way to withdraw one. */
export function useMyRequests() {
  const { queries } = useWebRuntime();
  const cache = useQueryClient();
  const query = queries.userQueries.myRequests();
  const { data, isPending } = useQuery({ ...query, refetchInterval: POLL_MS });
  const reload = () => cache.invalidateQueries({ queryKey: query.queryKey });
  const progress = useRequestEvents(() => void reload());
  const { cancelling, cancel } = useCancel(reload);
  return { requests: data?.requests, isPending, progress, cancelling, cancel };
}
