import { useAdminHost, usePoll } from '@kromatv/module-sdk';

const POLL_MS = 4000;

/** Whether apps can reach this server at its public address, null until the server said so. */
export function usePublicRoute() {
  const { client } = useAdminHost();
  return usePoll(['admin', 'network', 'public-route'], () => client.network.publicRoute(), POLL_MS)
    .data;
}
