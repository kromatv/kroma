import { normalizeServerUrl, type SavedServer } from '@kromatv/client/accounts';
import { useAccountStorage } from '@kromatv/ui';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useMemo, useState } from 'react';
import { serverLabel } from '#tv/app/server-label';
import type { Connection } from '#tv/shared/providers/connection';
import { initialServers } from '#tv/shared/server';

type ServerList = Pick<
  Connection,
  | 'servers'
  | 'activeServerUrl'
  | 'activeServerName'
  | 'addServer'
  | 'setActiveServer'
  | 'forgetServer'
>;

interface Known {
  servers: SavedServer[];
  active: string | null;
}

function useStoredServers() {
  const storage = useDeviceStore();
  const { loadSession } = useAccountStorage();
  return useState<Known>(() => {
    const session = loadSession();
    const servers = initialServers(storage);
    return { servers, active: session?.serverUrl ?? servers[0]?.url ?? null };
  });
}

function movedTo(known: Known, url: string): Known {
  const active = normalizeServerUrl(url);
  return known.active === active ? known : { ...known, active };
}

function without({ servers, active }: Known, forgotten: string): Known {
  const left = servers.filter((server) => server.url !== forgotten);
  const wasActive = active && normalizeServerUrl(active) === forgotten;
  return { servers: left, active: wasActive ? (left[0]?.url ?? null) : active };
}

/** The servers this television knows and the one it is on, which starts as the
 * remembered session's. */
export function useServerList(): ServerList {
  const { saveServer, forgetServer: forgetStored } = useAccountStorage();
  const [known, setKnown] = useStoredServers();

  const actions = useMemo(
    () => ({
      addServer: (url: string, name?: string | null) =>
        setKnown({ servers: saveServer({ url, name }), active: normalizeServerUrl(url) }),
      setActiveServer: (url: string) => setKnown((last) => movedTo(last, url)),
      forgetServer: (url: string) => {
        const forgotten = normalizeServerUrl(url);
        forgetStored(forgotten);
        setKnown((last) => without(last, forgotten));
      },
    }),
    [saveServer, forgetStored, setKnown],
  );

  return useMemo(
    () => ({
      servers: known.servers,
      activeServerUrl: known.active,
      activeServerName: serverLabel(known.servers, known.active),
      ...actions,
    }),
    [known, actions],
  );
}
