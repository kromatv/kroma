import { discoverServer } from '@kromatv/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ServerBrowse } from '#tv/app/server-browse';
import { useWhenChanged } from '#tv/app/use-when-changed.hook';
import type { Connection } from '#tv/shared/providers/connection';

type KnownServers = Pick<Connection, 'servers' | 'addServer'>;
type Heard = (found: string | null) => void;

interface Discovery extends Pick<Connection, 'discovering' | 'discovered'> {
  /** Looks again, and gives back what stops it. */
  discover: () => () => void;
}

function useSweep(heard: Heard, browse?: ServerBrowse) {
  return useCallback(() => {
    let live = true;
    const settle = (found: string | null) => {
      if (live) {
        heard(found);
      }
    };
    void discoverServer({ browse }).then(settle, () => settle(null));
    return () => {
      live = false;
    };
  }, [heard, browse]);
}

function useDiscovered({ servers, addServer }: KnownServers) {
  const known = servers.length;
  const [discovering, setDiscovering] = useState(known === 0);
  const [discovered, setDiscovered] = useState<string[]>([]);
  useWhenChanged(known === 0, setDiscovering);

  const heard = useCallback<Heard>(
    (found) => {
      setDiscovering(false);
      if (!found) {
        return;
      }
      setDiscovered((listed) => (listed.includes(found) ? listed : [...listed, found]));
      if (known === 0) {
        addServer(found);
      }
    },
    [known, addServer],
  );
  return { discovering, setDiscovering, discovered, heard };
}

/** Looks for servers on the network: on its own while none is saved, adopting
 * the first it finds, and whenever `discover` asks. */
export function useServerDiscovery(list: KnownServers, browse?: ServerBrowse): Discovery {
  const { discovering, setDiscovering, discovered, heard } = useDiscovered(list);
  const sweep = useSweep(heard, browse);
  const none = list.servers.length === 0;

  useEffect(() => (none ? sweep() : undefined), [none, sweep]);

  const discover = useCallback(() => {
    setDiscovering(true);
    const stop = sweep();
    return () => {
      stop();
      setDiscovering(false);
    };
  }, [sweep, setDiscovering]);

  return useMemo(
    () => ({ discovering, discovered, discover }),
    [discovering, discovered, discover],
  );
}
