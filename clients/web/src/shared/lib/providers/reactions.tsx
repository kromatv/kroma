import type { SubjectId } from '@kromatv/client/media';
import type { Reaction } from '@kromatv/client/playback';
import { useRequiredContext } from '@kromatv/ui/kit';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useMemo } from 'react';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

interface Said {
  id: SubjectId;
  reaction: Reaction;
}

interface Change {
  id: SubjectId;
  reaction: Reaction | null;
}

interface ReactionsValue {
  ready: boolean;
  said: readonly Said[];
  reactionOf: (id: SubjectId) => Reaction | null;
  react: (id: SubjectId, reaction: Reaction | null) => void;
}

interface NotInterestedValue {
  ready: boolean;
  ids: readonly SubjectId[];
  isNotInterested: (id: SubjectId) => boolean;
  toggle: (id: SubjectId) => void;
}

const NONE: readonly Said[] = [];

const ReactionsContext = createContext<ReactionsValue | null>(null);

function changed(said: readonly Said[] | undefined, { id, reaction }: Change): Said[] {
  const others = (said ?? NONE).filter((one) => one.id !== id);
  return reaction ? [{ id, reaction }, ...others] : others;
}

function send({ client }: WebRuntime, { id, reaction }: Change): Promise<void> {
  return reaction ? client.playback.react(id, reaction) : client.playback.unreact(id);
}

function useChange(runtime: WebRuntime): (change: Change) => void {
  const queryClient = useQueryClient();
  const { userQueries } = runtime.queries;
  const list = userQueries.reactions().queryKey;
  const { mutate } = useMutation({
    mutationFn: (change: Change) => send(runtime, change),
    onMutate: (change) => {
      queryClient.setQueryData(list, (said) => changed(said, change));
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

/** Holds what the account said of each title (not for me, like, love) for every
 * poster, menu and title page, and refreshes what the home recommends once one
 * of them changes. */
export function ReactionsProvider({ children }: Readonly<{ children: ReactNode }>) {
  const runtime = useWebRuntime();
  const { user, ready: authReady } = useAuth();
  const signedIn = authReady && Boolean(user);
  const list = useQuery({ ...runtime.queries.userQueries.reactions(), enabled: signedIn });
  const change = useChange(runtime);
  const said = signedIn ? (list.data ?? NONE) : NONE;
  const ready = authReady && (!signedIn || list.isFetched);

  const value = useMemo<ReactionsValue>(() => {
    const held = new Map(said.map((one) => [one.id, one.reaction]));
    return {
      ready,
      said,
      reactionOf: (id) => held.get(id) ?? null,
      react: (id, reaction) => change({ id, reaction }),
    };
  }, [said, ready, change]);

  return <ReactionsContext.Provider value={value}>{children}</ReactionsContext.Provider>;
}

/** Throws if used outside `<ReactionsProvider>`. */
export function useReactions(): ReactionsValue {
  return useRequiredContext(
    ReactionsContext,
    'useReactions must be used within <ReactionsProvider>',
  );
}

/** The titles the account finds not for them, newest first, and a toggle for
 * one of them: the reactions seen by a poster or a menu that offers only that. */
export function useNotInterested(): NotInterestedValue {
  const { ready, said, reactionOf, react } = useReactions();
  return useMemo(() => {
    const refused = (id: SubjectId) => reactionOf(id) === 'not-for-me';
    return {
      ready,
      ids: said.filter((one) => one.reaction === 'not-for-me').map((one) => one.id),
      isNotInterested: refused,
      toggle: (id) => react(id, refused(id) ? null : 'not-for-me'),
    };
  }, [ready, said, reactionOf, react]);
}
