import type { KromaClient } from '@kromatv/client';
import { useDirectConnection } from '@kromatv/ui';
import { useMemo } from 'react';
import { useCatalogueSync } from '#tv/app/use-catalogue-sync.hook';
import { useServerHealth } from '#tv/shared/health/use-server-health.hook';
import type { Connection } from '#tv/shared/providers/connection';

type LiveServer = Pick<Connection, 'online' | 'serverVersion' | 'compat' | 'activity' | 'events'>;

interface LiveServerOptions {
  signedIn: boolean;
  refresh: (client: KromaClient) => Promise<void>;
}

/** What the server of `client` is doing while somebody is signed in: whether it
 * answers, and what it says as it happens, `refresh` being called when that
 * changes its titles. */
export function useLiveServer(
  client: KromaClient | null,
  { signedIn, refresh }: LiveServerOptions,
): LiveServer {
  const direct = useDirectConnection(client, signedIn);
  const { online, recheck, serverVersion, compat } = useServerHealth(client, signedIn, () =>
    direct.recheck(),
  );
  const { activity, events } = useCatalogueSync(client, signedIn, refresh, recheck);

  return useMemo(
    () => ({ online, serverVersion, compat, activity, events }),
    [online, serverVersion, compat, activity, events],
  );
}
