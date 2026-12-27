import { useServerProbes } from '#mobile/lib/use-server-probes.hook';
import type { SavedServerRow } from './saved-servers.component';
import type { FoundServerRow } from './server-picker.component';
import type { Phase } from './sign-in-flow';
import { useDiscoveryLoop } from './sign-in-hooks';
import {
  foundRows,
  type KnownServers,
  onSeveralServers,
  savedRows,
  serverName,
  serversToProbe,
} from './sign-in-servers';

/** The servers as the sign-in screen reads them. `online` is undefined until a
 *  server has been asked, and `captionOf` is null while one server is all
 *  there is. */
export interface SignInServers {
  saved: SavedServerRow[];
  found: FoundServerRow[];
  online: (url: string) => boolean | undefined;
  nameOf: (url: string) => string;
  captionOf: (url: string) => string | null;
}

/** Asks every known server whether it is there, and looks for others on the
 *  network while `phase` is the choice of a server. */
export function useSignInServers(known: KnownServers, phase: Phase): SignInServers {
  const { servers, accounts } = known;
  const probes = useServerProbes(serversToProbe(known));
  const found = useDiscoveryLoop(phase.kind === 'server');
  const several = onSeveralServers(accounts);
  const nameOf = (url: string) => serverName(url, probes, servers);
  return {
    saved: savedRows(servers, probes),
    found: foundRows(found, servers),
    online: (url) => probes[url]?.online,
    nameOf,
    captionOf: (url) => (several ? nameOf(url) : null),
  };
}
