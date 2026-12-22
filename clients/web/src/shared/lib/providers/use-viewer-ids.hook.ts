import type { SubjectId } from '@kromatv/client/media';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type AuthValue, useAuth } from '#web/shared/lib/providers/auth';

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

function without(id: SubjectId): Change {
  return (ids) => ids.filter((other) => other !== id);
}

function useLoadedIds(load: Marks['load']) {
  const { client, user, ready: authReady } = useAuth();
  const [ids, setIds] = useState(NONE);
  const [loadedFor, setLoadedFor] = useState<typeof user>(null);
  const latest = useRef(ids);

  const change = useCallback((next: Change) => {
    latest.current = next(latest.current);
    setIds(latest.current);
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      return undefined;
    }
    let open = true;
    const settle = (loaded: Ids | null) => {
      if (open) {
        change((held) => loaded ?? held);
        setLoadedFor(user);
      }
    };
    load(client).then(settle, () => settle(null));
    return () => {
      open = false;
    };
  }, [client, user, authReady, load, change]);

  const ready = authReady && (!user || loadedFor === user);
  return { client, user, ready, ids: user ? ids : NONE, latest, change };
}

/** The titles the signed-in viewer marked, asked once a sign-in; none for a visitor,
 * who can mark nothing. A press shows at once and is undone if the server refuses it.
 * `holds` counts the presses the page has not drawn yet, and `note` takes in a mark
 * the server already made. */
export function useViewerIds({ load, add, remove, joined }: Marks) {
  const { client, user, ready, ids, latest, change } = useLoadedIds(load);

  const presses = useMemo(() => {
    const including = (id: SubjectId): Change => {
      return (held) => (held.includes(id) ? held : joined(held, id));
    };
    const press = (shown: Change, send: () => Promise<unknown>, undone: Change) => {
      if (user) {
        change(shown);
        send().catch(() => change(undone));
      }
    };
    return {
      add: (id: SubjectId) => press(including(id), () => add(client, id), without(id)),
      remove: (id: SubjectId) => press(without(id), () => remove(client, id), including(id)),
      note: (id: SubjectId) => (user ? change(including(id)) : undefined),
      holds: (id: SubjectId) => latest.current.includes(id),
    };
  }, [client, user, add, remove, joined, latest, change]);

  return { ready, ids, ...presses };
}
