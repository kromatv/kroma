import { useAdminHost, usePoll, useServerEvents } from '@kromatv/module-sdk';
import { useThrottledReload } from '#admin/shared/console/table-console';

const POLL_MS = 30_000;

/** Every request, kept fresh by the server's `request.updated`, under the one
 *  key the queue and a request's page share. */
export function useRequestList() {
  const { client } = useAdminHost();
  const poll = usePoll(['admin', 'requests', 'all'], () => client.requests.list(), POLL_MS);
  const throttled = useThrottledReload(poll.reload);
  useServerEvents((event) => {
    if (event.type === 'request.updated') {
      throttled();
    }
  });
  return poll;
}
