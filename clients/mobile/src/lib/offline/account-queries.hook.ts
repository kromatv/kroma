import {
  holdKeptQueries,
  keepQueries,
  type KeptScope,
  restoreQueries,
} from '@kromatv/client/query';
import { QueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { UNSENT_LANGUAGES } from '#mobile/lib/unsent-languages';
import { CHOSEN_TRACKS } from '#mobile/lib/chosen-tracks';
import type { OfflineOwner } from './account-folder';
import { QueryVault } from './query-vault';
import { vaultStore } from './vault-store';

/** One account's query cache, and whether what the phone kept for it is back
 *  in it yet. */
export interface AccountQueries {
  queryClient: QueryClient;
  ready: boolean;
}

interface Held extends AccountQueries {
  key: string;
  kept: { vault: QueryVault; scope: KeptScope } | null;
}

const RESTORE_WAIT_MS = 2500;

const keptScope = ({ serverUrl }: OfflineOwner): KeptScope => ({
  baseUrl: serverUrl,
  also: [['myListItems'], CHOSEN_TRACKS, UNSENT_LANGUAGES],
});

function makeQueryClient(owner: OfflineOwner | null): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 60_000, gcTime: 30 * 60_000, retry: 1 },
    },
  });
  if (owner) {
    holdKeptQueries(client, keptScope(owner));
  }
  return client;
}

function keyOf(owner: OfflineOwner | null): string {
  return owner ? `${owner.serverUrl}\n${owner.userId}` : '';
}

function fresh(owner: OfflineOwner | null): Held {
  return {
    key: keyOf(owner),
    kept: owner && { vault: new QueryVault(owner), scope: keptScope(owner) },
    queryClient: makeQueryClient(owner),
    ready: owner === null,
  };
}

async function restore(queryClient: QueryClient, vault: QueryVault): Promise<void> {
  const late = new Promise<[]>((resolve) => setTimeout(() => resolve([]), RESTORE_WAIT_MS));
  restoreQueries(queryClient, await Promise.race([vault.read(), late]));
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
    if (!held.kept || held.ready) {
      return undefined;
    }
    let live = true;
    void restore(held.queryClient, held.kept.vault).finally(() => {
      if (live) {
        setHeld((was) => (was === held ? { ...held, ready: true } : was));
      }
    });
    return () => {
      live = false;
    };
  }, [held]);

  const { queryClient, ready, kept } = held;
  useEffect(() => {
    if (!ready || !kept) {
      return undefined;
    }
    return keepQueries(queryClient, kept.scope, vaultStore(kept.vault));
  }, [queryClient, ready, kept]);

  return { queryClient, ready };
}
