import type { SubjectId } from '@kromatv/client/media';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useMemo } from 'react';
import type { WebRuntime } from '#web/shared/lib/api';
import { useAuth } from '#web/shared/lib/auth';
import { useWebRuntime } from '#web/shared/lib/web-runtime';

interface NotInterestedValue {
  ready: boolean;
  ids: readonly SubjectId[];
  isNotInterested: (id: SubjectId) => boolean;
  toggle: (id: SubjectId) => void;
}

interface Change {
  id: SubjectId;
  refused: boolean;
}

const NONE: readonly SubjectId[] = [];

const NotInterestedContext = createContext<NotInterestedValue | null>(null);

function changed(ids: readonly SubjectId[] | undefined, { id, refused }: Change): SubjectId[] {
  const others = (ids ?? NONE).filter((other) => other !== id);
  return refused ? [id, ...others] : others;
}

function send({ client }: WebRuntime, { id, refused }: Change): Promise<void> {
  return refused ? client.playback.markNotInterested(id) : client.playback.unmarkNotInterested(id);
}

function useChange(runtime: WebRuntime): (change: Change) => void {
  const queryClient = useQueryClient();
  const { userQueries } = runtime.queries;
  const list = userQueries.notInterested().queryKey;
  const { mutate } = useMutation({
    mutationFn: (change: Change) => send(runtime, change),
    onMutate: (change) => {
      queryClient.setQueryData(list, (ids) => changed(ids, change));
    },
    onSettled: () =>
      Promise.all(
        [
          list,
          userQueries.home().queryKey,
          userQueries.bandsOf('movies'),
          userQueries.bandsOf('shows'),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ),
  });
  return mutate;
}

/** Holds the titles the account said it is not interested in, for every poster
 * and menu, and refreshes what the home recommends once one of them changes. */
export function NotInterestedProvider({ children }: Readonly<{ children: ReactNode }>) {
  const runtime = useWebRuntime();
  const { user, ready: authReady } = useAuth();
  const signedIn = authReady && Boolean(user);
  const list = useQuery({ ...runtime.queries.userQueries.notInterested(), enabled: signedIn });
  const change = useChange(runtime);
  const ids = signedIn ? (list.data ?? NONE) : NONE;
  const ready = authReady && (!signedIn || list.isFetched);

  const value = useMemo<NotInterestedValue>(() => {
    const held = new Set(ids);
    return {
      ready,
      ids,
      isNotInterested: (id) => held.has(id),
      toggle: (id) => change({ id, refused: !held.has(id) }),
    };
  }, [ids, ready, change]);

  return <NotInterestedContext.Provider value={value}>{children}</NotInterestedContext.Provider>;
}

function outsideProvider(): never {
  throw new Error('useNotInterested must be used within <NotInterestedProvider>');
}

/** Throws if used outside `<NotInterestedProvider>`. */
export function useNotInterested(): NotInterestedValue {
  return useContext(NotInterestedContext) ?? outsideProvider();
}
