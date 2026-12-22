import { ItemId, type SubjectId } from '@kromatv/client/media';
import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext, type ReactNode, useCallback, useMemo } from 'react';
import { type Marks, useViewerIds } from '#web/shared/lib/providers/use-viewer-ids.hook';

interface WatchedValue {
  ready: boolean;
  ids: readonly SubjectId[];
  isWatched: (id: SubjectId) => boolean;
  setWatched: (id: SubjectId, watched: boolean) => void;
  toggleWatched: (id: SubjectId) => void;
  /** Adopt a watched flag the server already set (a progress save that crossed
   * the line), so the set agrees without a round trip. */
  noteWatched: (id: SubjectId) => void;
}

const WATCHED: Marks = {
  load: (client) => client.playback.watched(),
  add: (client, id) => client.playback.markWatched(ItemId.parse(id)),
  remove: (client, id) => client.playback.unmarkWatched(ItemId.parse(id)),
  joined: (ids, id) => [...ids, id],
};

const WatchedContext = createContext<WatchedValue | null>(null);

/** Holds which titles the viewer watched, loaded once for every poster and page. */
export function WatchedProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { ready, ids, add, remove, note, holds } = useViewerIds(WATCHED);

  const setWatched = useCallback(
    (id: SubjectId, watched: boolean) => {
      const press = watched ? add : remove;
      if (holds(id) !== watched) {
        press(id);
      }
    },
    [holds, add, remove],
  );

  const value = useMemo<WatchedValue>(() => {
    const seen = new Set(ids);
    return {
      ready,
      ids,
      isWatched: (id) => seen.has(id),
      setWatched,
      toggleWatched: (id) => setWatched(id, !seen.has(id)),
      noteWatched: note,
    };
  }, [ids, ready, setWatched, note]);

  return <WatchedContext.Provider value={value}>{children}</WatchedContext.Provider>;
}

/** Throws if used outside `<WatchedProvider>`. */
export function useWatched(): WatchedValue {
  return useRequiredContext(WatchedContext, 'useWatched must be used within <WatchedProvider>');
}
