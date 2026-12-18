import { onlineManager, type QueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import { type HealthRoute, phoneReach } from './phone-reach';
import { type ServerReach, watchServerReach } from './reach';

interface OfflineView {
  ready: boolean;
  recheck: () => void;
}

const Ctx = createContext<OfflineView>({ ready: true, recheck: () => undefined });

function useRecheck(client: HealthRoute | null, queryClient: QueryClient): () => void {
  const reach = useRef<ServerReach | null>(null);
  useEffect(() => {
    if (!client) {
      return undefined;
    }
    const watch = watchServerReach(phoneReach(client));
    const stopListening = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated') {
        return;
      }
      const { action } = event;
      if (action.type === 'failed' || action.type === 'error') {
        watch.suspect(action.error);
      }
    });
    reach.current = watch;
    return () => {
      stopListening();
      watch.stop();
      reach.current = null;
    };
  }, [client, queryClient]);
  return useCallback(() => reach.current?.recheck(), []);
}

/** Watches whether the signed-in server answers and tells the screens below
 *  whether the reads the phone kept are back in `queryClient` (`ready`). */
export function OfflineProvider({
  client,
  queryClient,
  ready,
  children,
}: Readonly<{
  client: HealthRoute | null;
  queryClient: QueryClient;
  ready: boolean;
  children: ReactNode;
}>) {
  const recheck = useRecheck(client, queryClient);
  const view = useMemo<OfflineView>(() => ({ ready, recheck }), [ready, recheck]);
  return <Ctx.Provider value={view}>{children}</Ctx.Provider>;
}

/** True once the reads the phone kept for this account are back in its cache. */
export function useKeptReadsReady(): boolean {
  return useContext(Ctx).ready;
}

/** Asks the server again now, for a person pulling a screen to refresh it. */
export function useRecheckServer(): () => void {
  return useContext(Ctx).recheck;
}

const isOnline = () => onlineManager.isOnline();
const subscribeOnline = (listener: () => void) => onlineManager.subscribe(listener);

/** False while the signed-in server is out of reach. */
export function useServerReachable(): boolean {
  return useSyncExternalStore(subscribeOnline, isOnline);
}
