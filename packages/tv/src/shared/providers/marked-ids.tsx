import type { KromaClient } from '@kromatv/client';
import type { SubjectId } from '@kromatv/client/media';
import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext, type ReactNode, useCallback } from 'react';
import { useSignedInState } from '#tv/shared/providers/signed-in-state.hook';

/** What the viewer said of titles by hand, one id at a time. */
export interface MarkedIds {
  has: (id: SubjectId) => boolean;
  toggle: (id: SubjectId) => void;
  /** Asks for them again when a screen that shows them opens. */
  revisit: () => void;
}

/** How one kind of mark is read from the server and sent back to it. */
export interface Marks {
  load: (client: KromaClient) => Promise<readonly SubjectId[]>;
  mark: (client: KromaClient, id: SubjectId) => Promise<unknown>;
  unmark: (client: KromaClient, id: SubjectId) => Promise<unknown>;
}

type Ids = ReadonlySet<SubjectId>;

const NOTHING = () => undefined;
const NO_IDS: Ids = new Set();

function idSet(list: readonly SubjectId[]): Ids {
  return new Set(list);
}

function withId(ids: Ids, id: SubjectId): Ids {
  return ids.has(id) ? ids : new Set(ids).add(id);
}

function withoutId(ids: Ids, id: SubjectId): Ids {
  if (!ids.has(id)) {
    return ids;
  }
  const next = new Set(ids);
  next.delete(id);
  return next;
}

function useMarkedIds(marks: Marks, onChange: () => void): MarkedIds {
  const load = (client: KromaClient) => marks.load(client).then(idSet);
  const { state: ids, setState: setIds, client, revisit } = useSignedInState(load, NO_IDS);

  const toggle = useCallback(
    (id: SubjectId) => {
      if (!client) {
        return;
      }
      const [apply, undo, send] = ids.has(id)
        ? [withoutId, withId, marks.unmark]
        : [withId, withoutId, marks.mark];
      setIds((prev) => apply(prev, id));
      send(client, id).then(onChange, () => setIds((prev) => undo(prev, id)));
    },
    [client, ids, marks, onChange, setIds],
  );

  return { has: (id) => ids.has(id), toggle, revisit };
}

/** A provider and its hook for one kind of mark, held for the signed-in viewer.
 * A press changes the set at once and sets it back if the server refuses; the
 * provider's `onChange` runs once the server took it. */
export function createMarkedIds(name: string, marks: Marks) {
  const Ctx = createContext<MarkedIds | null>(null);

  function Provider({
    children,
    onChange = NOTHING,
  }: Readonly<{ children: ReactNode; onChange?: () => void }>) {
    const value = useMarkedIds(marks, onChange);
    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
  }

  function useMarks(): MarkedIds {
    return useRequiredContext(Ctx, `use${name}() must be used inside <${name}Provider>`);
  }

  return { Provider, useMarks };
}
