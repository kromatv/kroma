import { hasPermission, loadSession } from '@kromatv/client/accounts';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';

const unanswered = () => undefined;

/** Asks for the requests of the reader, which My requests opens on. */
export function myRequestsAhead({ queries, queryClient }: WebRuntime): void {
  void queryClient.query(queries.userQueries.myRequests()).catch(unanswered);
}

/** Asks for what is trending, which Search opens on for someone who may request. */
export function trendingAhead({ queries, queryClient }: WebRuntime): void {
  const user = loadSession()?.user;
  if (user && hasPermission(user, 'requests.create')) {
    void queryClient.query(queries.discoverQueries.trendingNow()).catch(unanswered);
  }
}
