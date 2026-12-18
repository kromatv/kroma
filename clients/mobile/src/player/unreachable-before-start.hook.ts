import { useState } from 'react';
import { useServerReachable } from '#mobile/lib/offline/offline';

interface Lookup {
  isPending: boolean;
  isError?: boolean;
}

/** The reads a streamed title waits on before its player opens. */
export interface TitleReads {
  item: Lookup;
  progress: Lookup;
}

/** True while the server is out of reach and the title has not started
 *  streaming. Once its reads were in with the server in reach it stays false,
 *  so a connection lost mid-play leaves the player to its own recovery. */
export function useUnreachableBeforeStart({ item, progress }: TitleReads): boolean {
  const reachable = useServerReachable();
  const [started, setStarted] = useState(false);
  const ready = !item.isPending && !item.isError && !progress.isPending;
  if (ready && reachable && !started) {
    setStarted(true);
  }
  return !reachable && !started;
}
