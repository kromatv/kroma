import type { KromaClient } from '@kromatv/client';
import type { SubjectId } from '@kromatv/client/media';
import type { Reaction } from '@kromatv/client/playback';
import { createContext, type ReactNode, useCallback, useContext, useMemo } from 'react';
import { useRecommend } from '#tv/app/providers/recommend';
import { useSignedInState } from '#tv/app/providers/signed-in-state.hook';

interface Reactions {
  of: (id: SubjectId) => Reaction | null;
  set: (id: SubjectId, reaction: Reaction | null) => void;
}

type Held = ReadonlyMap<SubjectId, Reaction>;

const NONE: Held = new Map();

const Ctx = createContext<Reactions | null>(null);

function load(client: KromaClient): Promise<Held> {
  return client.playback
    .reactions()
    .then((list) => new Map(list.map(({ id, reaction }) => [id, reaction])));
}

function send(client: KromaClient, id: SubjectId, reaction: Reaction | null): Promise<unknown> {
  return reaction ? client.playback.react(id, reaction) : client.playback.unreact(id);
}

function withReaction(held: Held, id: SubjectId, reaction: Reaction | null): Held {
  const next = new Map(held);
  if (reaction) {
    next.set(id, reaction);
  } else {
    next.delete(id);
  }
  return next;
}

function useHeldReactions(onChange: () => void): Reactions {
  const { state: held, setState: setHeld, client } = useSignedInState(load, NONE);

  const set = useCallback(
    (id: SubjectId, reaction: Reaction | null) => {
      if (!client) {
        return;
      }
      const before = held.get(id) ?? null;
      setHeld((prev) => withReaction(prev, id, reaction));
      send(client, id, reaction).then(onChange, () =>
        setHeld((prev) => withReaction(prev, id, before)),
      );
    },
    [client, held, onChange, setHeld],
  );

  return useMemo(() => ({ of: (id) => held.get(id) ?? null, set }), [held, set]);
}

/** What the viewer said of titles, held for the signed-in viewer. A change
 * shows at once and is set back if the server refuses it; once the server took
 * it, the home asks for its rows again. */
export function ReactionsProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { refresh } = useRecommend();
  const value = useHeldReactions(refresh);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function outsideProvider(): never {
  throw new Error('useReactions() must be used inside <ReactionsProvider>');
}

/** Throws outside `<ReactionsProvider>`. */
export function useReactions(): Reactions {
  return useContext(Ctx) ?? outsideProvider();
}
