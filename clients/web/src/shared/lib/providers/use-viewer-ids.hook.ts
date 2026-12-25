import type { UserId } from '@kromatv/client/accounts';
import type { SubjectId } from '@kromatv/client/media';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type AuthValue, useAuth } from '#web/shared/lib/providers/auth';
import { useRefused } from '#web/shared/lib/use-refused.hook';

type Ids = readonly SubjectId[];
type Client = AuthValue['client'];
type Change = (ids: Ids) => Ids;

/** One kind of mark the viewer puts on titles: how the server holds it, and where a
 * new one goes among the others. */
export interface Marks {
  load: (client: Client) => Promise<Ids>;
  add: (client: Client, id: SubjectId) => Promise<unknown>;
  remove: (client: Client, id: SubjectId) => Promise<unknown>;
  joined: (ids: Ids, id: SubjectId) => Ids;
}

const NONE: Ids = [];

/** What each viewer of this page marked: one never sees, nor undoes, another's. */
type Held = ReadonlyMap<UserId, Ids>;

function heldBy(held: Held, viewer: UserId | undefined): Ids {
  return (viewer ? held.get(viewer) : undefined) ?? NONE;
}

function without(id: SubjectId): Change {
  return (ids) => ids.filter((other) => other !== id);
}

function useHeldIds(viewer: UserId | undefined) {
  const [held, setHeld] = useState<Held>(new Map());
  const latest = useRef(held);
  const heldNow = useCallback(() => heldBy(latest.current, viewer), [viewer]);
  const change = useCallback(
    (next: Change) => {
      if (viewer) {
        latest.current = new Map(latest.current).set(viewer, next(heldNow()));
        setHeld(latest.current);
      }
    },
    [viewer, heldNow],
  );
  return { ids: heldBy(held, viewer), heldNow, change };
}

function useLoadedIds(load: Marks['load']) {
  const { client, user, ready: authReady } = useAuth();
  const { ids, heldNow, change } = useHeldIds(user?.id);
  const [loadedFor, setLoadedFor] = useState<typeof user>(null);

  useEffect(() => {
    if (!authReady || !user) {
      return undefined;
    }
    let open = true;
    const settle = (loaded: Ids | null) => {
      if (open) {
        change((marked) => loaded ?? marked);
        setLoadedFor(user);
      }
    };
    load(client).then(settle, () => settle(null));
    return () => {
      open = false;
    };
  }, [client, user, authReady, load, change]);

  const ready = authReady && (!user || loadedFor === user);
  return { client, user, ready, ids, heldNow, change };
}

/** The titles the signed-in viewer marked, asked once a sign-in; none for a visitor,
 * who can mark nothing. A press shows at once. One the server refuses is undone, and
 * the viewer told why.
 * `holds` counts the presses the page has not drawn yet, and `note` takes in a mark
 * the server already made. */
export function useViewerIds({ load, add, remove, joined }: Marks) {
  const { client, user, ready, ids, heldNow, change } = useLoadedIds(load);
  const refused = useRefused();

  const presses = useMemo(() => {
    const including = (id: SubjectId): Change => {
      return (marked) => (marked.includes(id) ? marked : joined(marked, id));
    };
    const press = (shown: Change, send: () => Promise<unknown>, undone: Change) => {
      if (user) {
        change(shown);
        send().catch((error: unknown) => {
          change(undone);
          refused(error);
        });
      }
    };
    return {
      add: (id: SubjectId) => press(including(id), () => add(client, id), without(id)),
      remove: (id: SubjectId) => press(without(id), () => remove(client, id), including(id)),
      note: (id: SubjectId) => change(including(id)),
      holds: (id: SubjectId) => heldNow().includes(id),
    };
  }, [client, user, add, remove, joined, heldNow, change, refused]);

  return { ready, ids, ...presses };
}
