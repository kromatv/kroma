import { QueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { keepQueries } from './keep-queries';
import { holdKeptQueries, restoreQueries } from './kept-queries';
import type { OfflineOwner } from './account-folder';
import { queryVault } from './query-vault';

/** One account's query cache, and whether what the phone kept for it is back
 *  in it yet. */
export interface AccountQueries {
  queryClient: QueryClient;
  ready: boolean;
}

interface Held extends AccountQueries {
  key: string;
  owner: OfflineOwner | null;
}

const RESTORE_WAIT_MS = 2500;

function makeQueryClient(owner: OfflineOwner | null): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 60_000, gcTime: 30 * 60_000, retry: 1 },
    },
  });
  if (owner) {
    holdKeptQueries(client, owner.serverUrl);
  }
  return client;
}

function keyOf(owner: OfflineOwner | null): string {
  return owner ? `${owner.serverUrl}\n${owner.userId}` : '';
}

function fresh(owner: OfflineOwner | null): Held {
  return { key: keyOf(owner), owner, queryClient: makeQueryClient(owner), ready: owner === null };
}

async function restore(held: Held, owner: OfflineOwner): Promise<void> {
  const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), RESTORE_WAIT_MS));
  const kept = await Promise.race([queryVault(owner).read(), late]);
  if (kept) {
    restoreQueries(held.queryClient, kept, Date.now());
  }
}

/** A query cache per signed-in account, so switching accounts drops everything.
 *  A signed-in account's cache starts with what the phone kept for it, and keeps
 *  every read it gets from then on; `ready` turns true once the kept reads are
 *  back, which the screens behind the sign-in wait for. */
export function useAccountQueries(owner: OfflineOwner | null): AccountQueries {
  const [held, setHeld] = useState(() => fresh(owner));
  const key = keyOf(owner);
  if (held.key !== key) {
    setHeld(fresh(owner));
  }

  useEffect(() => {
    const restoring = held.owner;
    if (!restoring || held.ready) {
      return undefined;
    }
    let live = true;
    void restore(held, restoring).finally(() => {
      if (live) {
        setHeld((was) => (was === held ? { ...held, ready: true } : was));
      }
    });
    return () => {
      live = false;
    };
  }, [held]);

  const { queryClient, ready, owner: keeping } = held;
  useEffect(() => {
    if (!ready || !keeping) {
      return undefined;
    }
    return keepQueries(queryClient, keeping.serverUrl, queryVault(keeping));
  }, [queryClient, ready, keeping]);

  return { queryClient, ready };
}
